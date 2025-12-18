module.exports = class UpdateShipping {
  constructor() {
    this.Validation = require('../../../classes/Validation')
    this.HttpError = require('../../../classes/HttpError')
    this.mongoose = require('mongoose')
    this.shipping_model = require('../../../database/models/DeliveryShipping')
    this.delivery_model = require('../../../database/models/Delivery')
    this.invoice_model = require('../../../database/models/Invoices')
    this.variable_expense_model = require('../../../database/models/VariableExpense')
    this.movement_model = require('../../../database/models/Movement')
    this.Movements = require('../../FinancialManagementController/classes/Movements')
    this.SaveVariableExpense = require('../../VariableExpenseController/classes/SaveVariableExpense')
  }

  async buildExpenseDescription({ session, delivery_id, invoice_id }) {
    const delivery = await this.delivery_model.findById(delivery_id).session(session).select('name').lean()
    const invoice = await this.invoice_model.findById(invoice_id).session(session).select('remission_number order_number').lean()

    const deliveryName = delivery?.name || 'Desconocido'
    const invoiceNumber = invoice?.remission_number || invoice?.order_number || 'N/A'
    return `Envío a domicilio ${deliveryName}, remisión ${invoiceNumber}`
  }

  validate(payload) {
    const { z } = require('zod')
    const isValidObjectId = this.mongoose.isValidObjectId

    const schema = z.object({
      company_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador de la empresa es requerido.' }),
      shipping_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador del envío es requerido.' }),
      delivery_id: z.any().optional().refine(v => (v === undefined || isValidObjectId(v)), { message: 'El identificador del domiciliario es inválido.' }),
      payer_mode: z.enum(['cash', 'destination'], { message: 'El modo de pago no es válido.' }).optional(),
      amount: z.preprocess(v => (v === undefined ? undefined : Number(v)), z.number({ message: 'El monto es requerido.' }).min(0, { message: 'El monto no puede ser negativo.' }).optional()),
      source: z.any().optional().refine(v => (v === undefined || isValidObjectId(v)), { message: 'El origen es inválido.' }),
    }).refine((data) => {
      return !(data.delivery_id === undefined && data.payer_mode === undefined && data.amount === undefined)
    }, { message: 'Debe enviar al menos un campo para actualizar.' })

    const { success, data, error } = schema.safeParse(payload || {})
    if (!success) throw new this.HttpError(error.issues.map(e => e.message).join(', '), 400, 'VALIDATION_ERROR')

    return data
  }

  async exec(payload) {
    const session = await this.mongoose.startSession()
    let committed = false
    try {
      await session.startTransaction()

      const user = payload?.user ? { ...payload.user, full_name: (payload.user?.full_name || payload.user?.name || payload.user?.fullName || '').toString() } : payload?.user

      const { company_id, shipping_id, delivery_id, payer_mode, amount, source } = this.validate(payload)
      const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
      const shippingId = this.Validation.oid(shipping_id, 'El identificador del envío es requerido.')

      const current = await this.shipping_model.findOne({ _id: shippingId, company }).session(session).lean()
      if (!current) return null

      const nextDeliveryId = (delivery_id === undefined) ? current.delivery : delivery_id
      const nextPayerMode = (payer_mode === undefined) ? current.payer_mode : payer_mode
      const nextAmount = (amount === undefined) ? current.amount : amount

      // Actualizar shipping
      let updatedShipping = await this.shipping_model.findOneAndUpdate(
        { _id: shippingId, company },
        {
          $set: {
            ...(delivery_id !== undefined ? { delivery: nextDeliveryId } : {}),
            ...(payer_mode !== undefined ? { payer_mode: nextPayerMode } : {}),
            ...(amount !== undefined ? { amount: nextAmount, balance: nextAmount } : {}),
          }
        },
        { new: true }
      ).session(session).lean()

      // Sincronizar gasto variable si aplica
      // Helper: obtener el source usado en el movimiento original del gasto
      const getExpenseSource = async (expenseId) => {
        const exp = await this.variable_expense_model.findById(expenseId).session(session).select({ movements: 1 }).lean()
        const movId = exp?.movements?.[0] || null
        if (!movId) return null
        const mov = await this.movement_model.findById(movId).session(session).select({ source: 1 }).lean()
        return mov?.source || null
      }

      const ensureUser = () => {
        if (!user || !user?._id || !user?.full_name) {
          throw new this.HttpError('La sesión del usuario es requerida.', 400, 'VALIDATION_ERROR')
        }
      }

      // CASE 1: cash -> destination (eliminar gasto)
      if (current.payer_mode === 'cash' && nextPayerMode === 'destination' && current.variable_expense) {
        ensureUser()
        const expenseId = current.variable_expense
        const expSource = await getExpenseSource(expenseId)

        // Revertir impacto de caja creando un movimiento inverso
        if (expSource) {
          const delta = Number(current.amount || 0)
          if (delta !== 0) {
            const movements = new this.Movements({ session })
            await movements.newMovement({
              target: expenseId,
              movement_type: 'variable_expense',
              amount: -delta,
              source: expSource,
              company_id: company,
              user,
            })
          }
        }

        // Archivar gasto y quitar referencia
        await this.variable_expense_model.updateOne(
          { _id: expenseId, company },
          { $set: { isArchived: true, balance: 0 } },
          { session }
        )

        updatedShipping = await this.shipping_model.findOneAndUpdate(
          { _id: shippingId, company },
          { $set: { variable_expense: null } },
          { new: true }
        ).session(session).lean()
      }

      // CASE 2: destination -> cash (crear gasto)
      if (current.payer_mode === 'destination' && nextPayerMode === 'cash') {
        ensureUser()
        if (nextAmount > 0) {
          if (!source) throw new this.HttpError('El origen es requerido para registrar el gasto en caja.', 400, 'VALIDATION_ERROR')
          const description = await this.buildExpenseDescription({ session, delivery_id: nextDeliveryId, invoice_id: current.invoice })
          const expensePayload = {
            description,
            amount: nextAmount,
            balance: nextAmount,
            source,
            company_id: company,
            user,
            tag: 'Domicilio',
          }
          const saveVariableExpense = new this.SaveVariableExpense({ session })
          const expense = await saveVariableExpense.exec(expensePayload)
          const expenseId = expense?._id || null
          if (expenseId) {
            updatedShipping = await this.shipping_model.findOneAndUpdate(
              { _id: shippingId, company },
              { $set: { variable_expense: expenseId } },
              { new: true }
            ).session(session).lean()
          }
        }
      }

      // CASE 3: cash -> cash (actualizar gasto existente: monto/descripcion)
      if (nextPayerMode === 'cash' && (current.payer_mode === 'cash')) {
        ensureUser()
        const expenseId = current.variable_expense
        if (expenseId) {
          const expSource = await getExpenseSource(expenseId)
          const usedSource = expSource || source || null

          const description = await this.buildExpenseDescription({ session, delivery_id: nextDeliveryId, invoice_id: current.invoice })
          const delta = Number(nextAmount || 0) - Number(current.amount || 0)

          // Si el nuevo monto es 0, revertir y archivar gasto
          if (Number(nextAmount || 0) === 0) {
            if (!usedSource) throw new this.HttpError('El origen es requerido para ajustar el gasto.', 400, 'VALIDATION_ERROR')
            const movements = new this.Movements({ session })
            await movements.newMovement({
              target: expenseId,
              movement_type: 'variable_expense',
              amount: -Number(current.amount || 0),
              source: usedSource,
              company_id: company,
              user,
            })

            await this.variable_expense_model.updateOne(
              { _id: expenseId, company },
              { $set: { isArchived: true, balance: 0 } },
              { session }
            )

            updatedShipping = await this.shipping_model.findOneAndUpdate(
              { _id: shippingId, company },
              { $set: { variable_expense: null } },
              { new: true }
            ).session(session).lean()
          } else {
            // Actualizar descripción siempre
            await this.variable_expense_model.updateOne(
              { _id: expenseId, company, isArchived: false },
              { $set: { description, tag: 'Domicilio', amount: nextAmount } },
              { session }
            )

            // Ajustar caja por delta
            if (delta !== 0) {
              if (!usedSource) throw new this.HttpError('El origen es requerido para ajustar el gasto.', 400, 'VALIDATION_ERROR')

              // Preparar balance para que no quede negativo
              if (delta > 0) {
                await this.variable_expense_model.updateOne(
                  { _id: expenseId, company, isArchived: false },
                  { $inc: { balance: delta } },
                  { session }
                )
              }

              const movements = new this.Movements({ session })
              await movements.newMovement({
                target: expenseId,
                movement_type: 'variable_expense',
                amount: delta,
                source: usedSource,
                company_id: company,
                user,
              })

              // Si delta < 0, el movimiento aumenta el balance del gasto; normalizar a 0
              if (delta < 0) {
                await this.variable_expense_model.updateOne(
                  { _id: expenseId, company, isArchived: false },
                  { $set: { balance: 0 } },
                  { session }
                )
              }
            }
          }
        } else {
          // cash sin gasto previo (migración): si hay source, crear
          if (nextAmount > 0 && source) {
            ensureUser()
            const description = await this.buildExpenseDescription({ session, delivery_id: nextDeliveryId, invoice_id: current.invoice })
            const expensePayload = {
              description,
              amount: nextAmount,
              balance: nextAmount,
              source,
              company_id: company,
              user,
              tag: 'Domicilio',
            }
            const saveVariableExpense = new this.SaveVariableExpense({ session })
            const expense = await saveVariableExpense.exec(expensePayload)
            const expenseId = expense?._id || null
            if (expenseId) {
              updatedShipping = await this.shipping_model.findOneAndUpdate(
                { _id: shippingId, company },
                { $set: { variable_expense: expenseId } },
                { new: true }
              ).session(session).lean()
            }
          }
        }
      }

      await session.commitTransaction(); committed = true
      return updatedShipping
    } catch (error) {
      if (!committed) await session.abortTransaction()
      throw error
    } finally {
      await session.endSession()
    }
  }
}

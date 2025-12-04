module.exports = class SaveShipping {
  constructor(props){
    const { session } = (props || {})
    this.session = session
    this.Validation = require('../../../classes/Validation')
    this.HttpError = require('../../../classes/HttpError')
    this.mongoose = require('mongoose')
    this.shipping_model = require('../../../database/models/DeliveryShipping')
    this.Movements = require('../../FinancialManagementController/classes/Movements')
    this.MOVEMENTS_TYPES = require('../../FinancialManagementController/constants').MOVEMENTS_TYPES
  }

  validate(payload){
    const { z } = require('zod')
    const isValidObjectId = this.mongoose.isValidObjectId
    const schema = require('../../../classes/Schema').documentMetadata({
      extend: {
        invoice_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador de la factura es inválido.' }),
        delivery_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador del domiciliario es inválido.' }),
        payer_mode: z.enum(['cash','destination'], { message: 'El modo de pago no es válido.' }),
        amount: z.number({ message: 'El monto es requerido.' }).min(0, { message: 'El monto no puede ser negativo.' }),
        source: z.any().optional().refine(v => (v === undefined || isValidObjectId(v)), { message: 'El origen es inválido.' }),
      }
    })
    .transform((data) => {
      data.invoice = data.invoice_id
      data.delivery = data.delivery_id
      data.company = data.company
      data.balance = data.amount
      return data
    })

    const { success, data, error } = schema.safeParse(payload)
    if (!success) throw new this.HttpError(error.issues.map(e => e.message).join(', '), 400, 'VALIDATION_ERROR')
    return data
  }

  async exec(payload){
    const session = this.session || await this.mongoose.startSession()
    let committed = false
    try {
      if (!this.session) await session.startTransaction()
      const data = this.validate(payload)
      const { user, company_id, payer_mode, amount, source } = payload
      const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')

      // Crear registro de envío
      let shipping = await this.shipping_model.create([{ 
        invoice: data.invoice,
        delivery: data.delivery,
        company: company,
        created_by: { _id: user?._id, name: user?.name },
        payer_mode,
        amount,
        balance: amount,
      }], { session })
      shipping = shipping?.[0] || null

      // Si paga en caja, registrar movimiento tipo gasto variable
      if (payer_mode === 'cash' && amount > 0 && source) {
        const movement_payload = {
          target: shipping._id,
          movement_type: this.MOVEMENTS_TYPES[1], // variable_expense
          amount,
          source,
          company_id: company,
          user,
        }
        const Movements = new this.Movements({ session, isSessionExternal: true })
        await Movements.newMovement(movement_payload)
      }

      if (!this.session) { await session.commitTransaction(); committed = true }
      return shipping
    } catch (error) {
      if (!this.session && !committed) await session.abortTransaction()
      throw error
    } finally {
      if (!this.session) await session.endSession()
    }
  }
}

module.exports = class UpdateVariableExpense {
    constructor(props) {
        const { session } = (props || {})
        this.session = session;
    }

    #mongoose = require('mongoose')
    #HttpError = require('../../../classes/HttpError')
    #Validation = require('../../../classes/Validation')
    #model_variable_expense = require('../../../database/models/VariableExpense')
    #model_movement = require('../../../database/models/Movement')
    #Movements = require('../../FinancialManagementController/classes/Movements')

    #validate(payload) {
        const { z } = require('zod')
        const isValidObjectId = this.#mongoose.isValidObjectId

        const schema = z.object({
            expense_id: z.any().refine((val) => isValidObjectId(val) === true, { message: 'El identificador del gasto es inválido.' }),
            company_id: z.any().refine((val) => isValidObjectId(val) === true, { message: 'El identificador del negocio no es válido.' }),
            user: z.object({
                _id: z.any().refine((val) => isValidObjectId(val) === true, { message: 'El identificador del usuario no es válido.' }),
            }, { message: 'La sesión del usuario es requerida.' }),
            description: z.string({ message: 'La descripción del gasto es requerida.' }).trim().min(5, { message: 'El detalle del gasto debe contener al menos 5 caracteres.' }),
            amount: z.number({ message: 'El monto del gasto es requerido.' }).refine((value) => (value > 0), { message: 'El monto del gasto debe ser superior a $ 0' }).optional(),
            tag: z.string().trim().optional(),
            is_admin_like: z.boolean().optional(),
        })

        const { success, data, error } = schema.safeParse(payload)
        if (success === false) throw new this.#HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
        return data
    }

    async exec(payload) {
        const isExternalSession = Boolean(this.session)
        const session = this.session || await this.#mongoose.startSession()

        try {
            if (!isExternalSession) await session.startTransaction()

            const data = this.#validate(payload)
            const { expense_id, company_id, user, description, amount, tag, is_admin_like = false } = data

            const company_oid = this.#Validation.oid(company_id, 'El identificador del negocio no es válido.')
            const expense_oid = this.#Validation.oid(expense_id, 'El identificador del gasto es inválido.')

            const current = await this.#model_variable_expense.findOne({
                _id: expense_oid,
                company: company_oid,
                isArchived: false,
            })
                .session(session)
                .lean()

            if (!current) throw new this.#HttpError('No se encontró el gasto.', 404, 'NOT_FOUND')

            const isOwner = String(current?.created_by?._id || '') === String(user?._id || '')
            if (!is_admin_like && !isOwner) throw new this.#HttpError('No tiene permisos para editar este gasto.', 403, 'FORBIDDEN')

            const cleanTag = (typeof tag === 'string' && tag.trim() !== '') ? tag.trim() : undefined

            const nextAmount = (typeof amount === 'number') ? amount : null
            const currentAmount = Number(current?.amount || 0)
            const delta = (typeof nextAmount === 'number') ? (Number(nextAmount) - currentAmount) : 0

            // Obtener source del gasto desde el primer movimiento
            let sourceId = null
            try {
                const firstMovementId = (current?.movements || [])?.[0] || null
                if (firstMovementId) {
                    const mov = await this.#model_movement
                        .findById(firstMovementId)
                        .session(session)
                        .select({ source: 1 })
                        .lean()
                    sourceId = mov?.source || null
                }
            } catch (_) { /* noop */ }

            // Actualizar datos base (incluye amount si viene)
            await this.#model_variable_expense.updateOne({
                _id: expense_oid,
                company: company_oid,
                isArchived: false,
            }, {
                $set: {
                    description: description,
                    tag: cleanTag,
                    ...(typeof nextAmount === 'number' ? { amount: nextAmount } : {}),
                }
            }, { session })

            // Si cambia el monto, registrar movimiento de ajuste para cuadrar caja/origen
            if (typeof nextAmount === 'number' && delta !== 0) {
                if (!sourceId) {
                    throw new this.#HttpError('No se pudo determinar el origen del gasto para ajustar el monto.', 400, 'VALIDATION_ERROR')
                }

                // Preparar balance para que no quede negativo durante el movimiento
                if (delta > 0) {
                    await this.#model_variable_expense.updateOne(
                        { _id: expense_oid, company: company_oid, isArchived: false },
                        { $inc: { balance: delta } },
                        { session }
                    )
                }

                const movements = new this.#Movements({ session })
                const movement = await movements.newMovement({
                    target: expense_oid,
                    movement_type: 'variable_expense',
                    amount: delta,
                    source: sourceId,
                    company_id: company_oid,
                    user,
                })

                // Enlazar movimiento al gasto
                if (this.#mongoose.isValidObjectId(movement?._id)) {
                    await this.#model_variable_expense.updateOne(
                        { _id: expense_oid, company: company_oid, isArchived: false },
                        { $push: { movements: movement._id } },
                        { session }
                    )
                }

                // Normalizar balance a 0
                if (delta < 0) {
                    await this.#model_variable_expense.updateOne(
                        { _id: expense_oid, company: company_oid, isArchived: false },
                        { $set: { balance: 0 } },
                        { session }
                    )
                }
            }

            const response = await this.#model_variable_expense
                .findById(expense_oid)
                .session(session)
                .populate([
                    {
                        path: 'movements',
                        select: { amount: 1, createdAt: 1 },
                        populate: {
                            path: 'source',
                            select: { name: 1 }
                        },
                    },
                    {
                        path: 'company',
                        select: { name: 1, _id: 1 }
                    }
                ])
                .lean()

            if (!isExternalSession) await session.commitTransaction()

            return response
        } catch (error) {
            if (!isExternalSession) await session.abortTransaction()
            throw error
        } finally {
            if (!isExternalSession) await session.endSession()
        }
    }
}

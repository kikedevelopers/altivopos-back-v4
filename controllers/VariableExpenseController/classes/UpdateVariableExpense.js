module.exports = class UpdateVariableExpense {
    constructor(props) {
        const { session } = (props || {})
        this.session = session;
    }

    #mongoose = require('mongoose')
    #HttpError = require('../../../classes/HttpError')
    #Validation = require('../../../classes/Validation')
    #model_variable_expense = require('../../../database/models/VariableExpense')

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
            const { expense_id, company_id, user, description, tag, is_admin_like = false } = data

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

            await this.#model_variable_expense.updateOne({
                _id: expense_oid,
                company: company_oid,
                isArchived: false,
            }, {
                $set: {
                    description: description,
                    tag: cleanTag,
                }
            }, { session })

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

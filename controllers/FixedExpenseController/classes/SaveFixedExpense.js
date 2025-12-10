module.exports = class SaveFixedExpense {
    constructor(props) {
        const { session } = (props || {})
        this.session = session
        this.Validation = require('../../../classes/Validation')
        this.HttpError = require('../../../classes/HttpError')
        this.mongoose = require('mongoose')
        this.model_fixed_expense = require('../../../database/models/FixedExpense')
    }

    validate(payload) {
        const { z } = require('zod')
        const isValidObjectId = this.mongoose.isValidObjectId
        const schema = require('../../../classes/Schema').documentMetadata({
            extend: {
                fixed_expense_id: z.any().optional().refine(v => (v === undefined || isValidObjectId(v)), { message: 'El identificador del gasto fijo es inválido.' }),
                name: z.string({ message: 'El nombre es requerido.' }).min(1, { message: 'El nombre no puede estar vacío.' }),
                base_amount: z.number({ message: 'El monto base es requerido.' }).min(0, { message: 'El monto base no puede ser negativo.' }),
                tag: z.string().trim().optional(),
            }
        })

        const { success, data, error } = schema.safeParse(payload)
        if (!success) throw new this.HttpError(error.issues.map(e => e.message).join(', '), 400, 'VALIDATION_ERROR')
        return data
    }

    async exec(payload) {
        const session = this.session || await this.mongoose.startSession()
        let committed = false
        try {
            if (!this.session) await session.startTransaction()

            const data = this.validate(payload)
            const { user, company_id, fixed_expense_id, name, base_amount, tag } = payload
            const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')

            let fixed_expense

            if (fixed_expense_id && this.mongoose.isValidObjectId(fixed_expense_id)) {
                // Update existing
                fixed_expense = await this.model_fixed_expense.findByIdAndUpdate(
                    fixed_expense_id,
                    {
                        name,
                        base_amount,
                        tag,
                    },
                    { new: true, session }
                ).lean()
            } else {
                // Create new
                const created = await this.model_fixed_expense.create([{
                    name,
                    base_amount,
                    tag,
                    company,
                    created_by: { _id: user?._id, name: user?.name },
                }], { session })
                fixed_expense = created?.[0] || null
            }

            if (!fixed_expense) throw new this.HttpError('No se pudo guardar el gasto fijo.', 500, 'SAVE_ERROR')

            if (!this.session) { await session.commitTransaction(); committed = true }
            return fixed_expense
        } catch (error) {
            if (!this.session && !committed) await session.abortTransaction()
            throw error
        } finally {
            if (!this.session) await session.endSession()
        }
    }
}

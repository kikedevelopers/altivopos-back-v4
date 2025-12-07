module.exports = class PayFixedExpense {
    constructor(props) {
        const { session } = (props || {})
        this.session = session
        this.Validation = require('../../../classes/Validation')
        this.HttpError = require('../../../classes/HttpError')
        this.mongoose = require('mongoose')
        this.model_fixed_expense = require('../../../database/models/FixedExpense')
        this.SaveVariableExpense = require('../../VariableExpenseController/classes/SaveVariableExpense')
    }

    validate(payload) {
        const { z } = require('zod')
        const isValidObjectId = this.mongoose.isValidObjectId
        const schema = require('../../../classes/Schema').documentMetadata({
            extend: {
                fixed_expense_id: z.any().refine(v => isValidObjectId(v), { message: 'El identificador del gasto fijo es inválido.' }),
                amount: z.number({ message: 'El monto es requerido.' }).min(0, { message: 'El monto no puede ser negativo.' }),
                source: z.any().refine(v => isValidObjectId(v), { message: 'El origen del pago es inválido.' }),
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
            const { user, company_id, fixed_expense_id, amount, source } = payload
            const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')

            // Get fixed expense
            const fixed_expense = await this.model_fixed_expense
                .findOne({ _id: fixed_expense_id, company, isArchived: false })
                .session(session)
                .lean()

            if (!fixed_expense) throw new this.HttpError('Gasto fijo no encontrado.', 404, 'NOT_FOUND')

            // Create variable expense
            const description = `Pago de ${fixed_expense.name}`
            const expensePayload = {
                description,
                amount,
                balance: amount,
                source,
                company_id: company,
                user,
            }

            const saveVariableExpense = new this.SaveVariableExpense({ session })
            const variable_expense = await saveVariableExpense.exec(expensePayload)

            if (!this.session) { await session.commitTransaction(); committed = true }
            return variable_expense
        } catch (error) {
            if (!this.session && !committed) await session.abortTransaction()
            throw error
        } finally {
            if (!this.session) await session.endSession()
        }
    }
}

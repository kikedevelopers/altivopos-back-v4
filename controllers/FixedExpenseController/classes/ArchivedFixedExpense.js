module.exports = class ArchivedFixedExpense {
    constructor() {
        this.Validation = require('../../../classes/Validation')
        this.HttpError = require('../../../classes/HttpError')
        this.mongoose = require('mongoose')
        this.model_fixed_expense = require('../../../database/models/FixedExpense')
    }

    async exec(payload) {
        try {
            const { company_id, fixed_expense_id } = payload
            const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
            const expense_id = this.Validation.oid(fixed_expense_id, 'El identificador del gasto fijo es requerido.')

            const expense = await this.model_fixed_expense.findOne({ _id: expense_id, company }).lean()
            if (!expense) throw new this.HttpError('Gasto fijo no encontrado.', 404, 'NOT_FOUND')

            const updated = await this.model_fixed_expense.findByIdAndUpdate(
                expense_id,
                { isArchived: !expense.isArchived },
                { new: true }
            ).lean()

            return updated
        } catch (error) {
            throw error
        }
    }
}

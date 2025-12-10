module.exports = class FindFixedExpenses {
    constructor() {
        this.Validation = require('../../../classes/Validation')
        this.HttpError = require('../../../classes/HttpError')
        this.mongoose = require('mongoose')
        this.model_fixed_expense = require('../../../database/models/FixedExpense')
    }

    #isValidObjectId = require("mongoose").isValidObjectId

    async exec(payload) {
        try {
            const { company_id, fixed_expense_id, archived = 0 } = payload
            const company = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')

            // Get one specific expense
            if (fixed_expense_id && this.#isValidObjectId(fixed_expense_id)) {
                const expense = await this.model_fixed_expense
                    .findOne({ _id: fixed_expense_id, company })
                    .lean()
                return expense
            }

            // Get all expenses
            const archivedFlag = (archived === 1 || archived === '1' || archived === true || archived === 'true')
            const filter = {
                company,
                isArchived: archivedFlag,
            }

            const expenses = await this.model_fixed_expense
                .find(filter)
                .sort({ createdAt: -1 })
                .lean()

            return expenses
        } catch (error) {
            throw error
        }
    }
}

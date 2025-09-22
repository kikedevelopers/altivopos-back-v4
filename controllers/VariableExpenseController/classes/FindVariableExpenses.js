
module.exports = class FindVariableExpenses {
    constructor() { }

    #isValidObjectId = require('mongoose').isValidObjectId
    #Validation = require('../../../classes/Validation')
    #HttpError = require('../../../classes/HttpError')
    #variable_expense_model = require('../../../database/models/VariableExpense')
    #Time = require('../../../classes/Time')
    #QueryConstructor = require('../../../classes/QueryConstructor')

    async exec(payload) {
        try {
            const isValidExpenseId = this.#isValidObjectId(payload?.expense_id)

            if (isValidExpenseId === true) {
                //
            } else {
                return await this.all(payload)
            }
        } catch (error) {
            throw error
        }
    }

    async all(payload) {
        try {
            const { company_id } = (payload || {})
            const company_oid = this.#Validation.oid(company_id, "El identificador del negocio no es valido.")

            const query = new this.#QueryConstructor({
                company_id: company_oid,
                is_archived: false,
                date_range: {
                    min_date: payload?.min_date,
                    max_date: payload?.max_date,
                }
            }).exec()

            // Filtro por usuario (solo si se recibe filter_user_id)
            let createdByFilter = {}
            if (payload?.filter_user_id) {
                const user_oid = this.#Validation.oid(payload.filter_user_id, "El identificador del usuario no es válido.")
                createdByFilter = { 'created_by._id': user_oid }
            }

            const variable_expenses = await this.#variable_expense_model.find({
                ...query,
                ...createdByFilter,
            })
                .select({ updatedAt: 0 })
                .populate([
                    {
                        path: "movements",
                        populate: {
                            path: "source",
                            select: { name: 1 }
                        },
                        select: { movement_type: 1, amount: 1, source: 1, source_entity: 1, isArchived: 1 }
                    },
                    {
                        path: "company",
                        select: { name: 1, _id: 1 }
                    }
                ])
                .sort({ createdAt: -1 })
                .lean()

            variable_expenses.forEach((expense) => {
                (expense?.movements || []).forEach((movement) => {
                    delete movement.source_entity
                })
            })

            return variable_expenses
        } catch (error) {
            throw error
        }
    }

}

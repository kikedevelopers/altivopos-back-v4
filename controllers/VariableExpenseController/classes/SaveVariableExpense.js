module.exports = class SaveVariableExpense {
    constructor(props) {
        const { session } = (props || {})
        this.session = session;
    }

    #isValidObjectId = require("mongoose").isValidObjectId
    #ValidateVariableExpense = require("./ValidateVariableExpense")
    #HttpError = require('../../../classes/HttpError')
    #model_variable_expense = require('../../../database/models/VariableExpense')
    #Validation = require('../../../classes/Validation')
    #Movements = require("../../FinancialManagementController/classes/Movements")
    #MOVEMENTS_TYPES = require("../../FinancialManagementController/constants").MOVEMENTS_TYPES
    #company_oid = null
    #expense_oid = null
    #user = null

    async exec(payload) {
        const isExternalSession = Boolean(this.session)
        const session = this.session || await require('mongoose').startSession()

        try {
            if (!isExternalSession) await session.startTransaction()

            const expense_data = this.#ValidateVariableExpense.validate(payload)
            const { company, source } = (expense_data || {})

            this.#company_oid = company
            this.#user = payload.user

            const expense = await this.#saveExpense(expense_data, session)

            if (this.#isValidObjectId(source) === true && this.#isValidObjectId(expense?._id)) {
                const BALANCE_EXPENSE = expense.balance
                await this.#registerMovement(source, BALANCE_EXPENSE, session)
            }

            const response = await this.#model_variable_expense
                .findById(this.#expense_oid)
                .session(session)
                .populate([
                    {
                        path: "movements",
                        select: { amount: 1, createdAt: 1 }
                    },
                    {
                        path: "company",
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

    async #saveExpense(payload, session) {
        const { source, ...expense_data } = (payload || {})
        let expense = await this.#model_variable_expense.create([expense_data], { session })
        expense = expense?.[0] || null

        if (!expense) throw new this.#HttpError("No se pudo guardar el gasto.", 500, "SAVE_EXPENSE_ERROR")

        this.#expense_oid = expense._id

        return expense
    }

    async #registerMovement(source_id, amount, session) {
        try {
            const source_oid = this.#Validation.oid(source_id, "El identificador del origen del movimiento es invalido.")
            const expense_oid = this.#Validation.oid(this.#expense_oid, "El identificador del gasto es invalido.")
            const movement_type = this.#MOVEMENTS_TYPES[1] // variable_expense

            const movement_payload = {
                target: expense_oid,
                movement_type: movement_type,
                amount: amount,
                source: source_oid,
                company_id: this.#company_oid,
                user: this.#user
            }

            const Movements = new this.#Movements({ session })
            const movement = await Movements.newMovement(movement_payload)

            if (this.#isValidObjectId(movement?._id)) {
                await this.#model_variable_expense.findByIdAndUpdate(expense_oid, {
                    $push: { movements: movement._id }
                })
                    .session(session)
                    .lean()
            }

        } catch (error) {
            throw error
        }
    }
}
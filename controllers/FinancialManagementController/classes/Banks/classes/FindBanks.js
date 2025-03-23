module.exports = class FindPockets {
    constructor(){}

    #model_bank = require('../../../../../database/models/Bank')
    #model_movement = require('../../../../../database/models/Movement')
    #Validation = require('../../../../../classes/Validation')
    #QueryConstructor = require('../../../../../classes/QueryConstructor')
    #maskString = require('../../../../../utils/maskString')
    #isValidObjectId = require('mongoose').isValidObjectId
    #company_oid = null


    async exec(payload){
        try {
            const { company_id, bank_id } = payload
            const isValidBankId = this.#isValidObjectId(bank_id)
            this.#company_oid = this.#Validation.oid(company_id, "El identificador de la empresa es invalido.")

            if( isValidBankId ){
                return await this.getOne(payload)
            }else{
                return await this.getAll(payload)
            }
        } catch (error) {
            throw error
        }
    }

    async getOne(payload){
        try {
            const { bank_id, include_movements=false, min_date, max_date } = payload

            const bank_oid = this.#Validation.oid(bank_id, "El identificador del banco es invalido.")

            const bank_query = new this.#QueryConstructor({
                _id: bank_oid,
                company_id: this.#company_oid,
            }).exec()

            const bank = await this.#model_bank.findOne(bank_query)
            .select({ company: 0 })
            .lean()

            if( include_movements === true && bank ){

                const movement_query = new this.#QueryConstructor({
                    company_id: this.#company_oid,
                    date_range: { min_date, max_date }
                }).exec()

                const movements = await this.#model_movement.find({
                    ...movement_query,
                    $or: [
                        {target: bank_oid},
                        {source: bank_oid},
                    ]
                })
                .populate({ path: 'target', select: { name: 1, _id: 1 } })
                .populate({ path: 'source', select: { name: 1, _id: 1, remission_number: 1 } })
                .select({ target: 1, target_entity: 1, movement_type: 1, amount: 1, source: 1, source_entity: 1, isArchived: 1, created_by: 1, createdAt: 1 })
                .sort({ createdAt: -1 })
                .lean()
                movements.forEach(movement => {

                    if( (movement?.movement_type === "variable_expense") ) movement.target.name = "Gasto variable"
                    if( (movement?.movement_type === "sale_payment") ) movement.source.name = `Venta #R${movement?.source?.remission_number || "<CONSECUTIVE>"}`

                    movement.is_income = bank._id.equals(movement?.target?._id)
                    delete movement.target_entity
                    delete movement.source_entity
                })

                bank.movements = movements
            }

            return bank
        } catch (error) {
            throw error
        }
    }

    async getAll(payload){
        try {
            const { only_name_and_balance="0", hide_account_number="0" } = (payload || {})
            const is_base_query = [true, "true", "1", 1].some((value) => (only_name_and_balance === value))
            const is_hide_account_number = [true, "true", "1", 1].some((value) => (hide_account_number === value))

            const extend_query_select = (is_base_query === true) ? { name: 1, account_number: 1, balance: 1 } : { company: 0, created_by: 0, updatedAt: 0 }

            const banks = await this.#model_bank.find({
                company: this.#company_oid,
                isArchived: false
            })
            .select(extend_query_select)
            .lean()

            if( is_hide_account_number === true ){
                banks.forEach(bank => {
                    bank.account_number = this.#maskString((bank?.account_number??""))
                })
            }

            return banks
        } catch (error) {
            throw error
        }
    }
}
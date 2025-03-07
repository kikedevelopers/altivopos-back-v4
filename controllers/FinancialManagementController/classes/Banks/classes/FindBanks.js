module.exports = class FindPockets {
    constructor(){}

    #model_bank = require('../../../../../database/models/Bank')
    #Validation = require('../../../../../classes/Validation')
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
            const { bank_id } = payload
            const bank_oid = this.#Validation.oid(bank_id, "El identificador del banco es invalido.")
            const bank = await this.#model_bank.findOne({
                _id: bank_oid,
                company: this.#company_oid
            })
            .select({ company: 0 })
            .lean()
            return bank
        } catch (error) {
            throw error
        }
    }

    async getAll(){

    }
}
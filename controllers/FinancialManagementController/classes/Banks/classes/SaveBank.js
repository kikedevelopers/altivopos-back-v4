module.exports = class SavePocket {
    constructor(){}

    #ValidateBank = require('./ValidateBank')
    #model_bank = require('../../../../../database/models/Bank')
    #HttpError = require('../../../../../classes/HttpError')

    async exec(payload){
        try {
            const data = this.#ValidateBank.validate(payload)
            await this.validateDuplicate(data) // Valida si el banco ya existe
            const bank = await this.#model_bank.create(data)
            return bank
        } catch (error) {
            throw error
        }
    }

    async validateDuplicate(data){
        try {
            const { company, account_number="" } = (data || {})
            const bank = await this.#model_bank.findOne({
                account_number,
                company,
                isArchived: false
            })
            if( bank ) throw new this.#HttpError(`Ya existe un banco con numero de cuenta terminado en (${account_number.slice(-4)}).`, 400, 'DUPLICATE_BANK')
        } catch (error) {
            throw error
        }
    }

}

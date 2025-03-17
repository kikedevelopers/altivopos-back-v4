module.exports = class UpdateBank {
    constructor(){}

    #ValidateBank = require('./ValidateBank')
    #model_bank = require('../../../../../database/models/Bank')
    #HttpError = require('../../../../../classes/HttpError')
    #Validation = require('../../../../../classes/Validation')

    #SELECT_FIELDS_BANK = {
        name: 1,
        account_number: 1,
        account_type: 1,
        type_account_holder: 1,
        balance: 1,
        isArchived: 1,
        createdAt: 1,
    }

    async exec(payload){
        try {
            const bank_oid = this.#Validation.oid(payload.bank_id, "El identificador del banco es invalido.")
            const data = this.#ValidateBank.validate(payload, {
                omit: ['initial_balance']
            })
            const { company, created_by, ...bank_data } = (data || {})

            await this.validateDuplicate({company, ...bank_data}) // Valida si el banco ya existe

            const bank = await this.#model_bank.findOneAndUpdate({ _id: bank_oid, company
            },{ $set: bank_data }, { new: true })
            .select(this.#SELECT_FIELDS_BANK)
            .lean()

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
            .select({ account_number: 1 })
            .lean()

            if( bank?.account_number !== account_number ){
                if( bank ) throw new this.#HttpError(`Ya existe un banco con numero de cuenta terminado en (${account_number.slice(-4)}).`, 400, 'DUPLICATE_BANK')
            }
        } catch (error) {
            throw error
        }
    }

}

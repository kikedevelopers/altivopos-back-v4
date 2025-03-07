module.exports = class SavePocket {
    constructor(){}

    #ValidatePocket = require('./ValidatePocket')
    #model_pocket = require('../../../../../database/models/Pocket')
    #HttpError = require('../../../../../classes/HttpError')

    async exec(payload){
        try {
            const data = this.#ValidatePocket.validate(payload)
            await this.validateDuplicate(data) // Valida si el bolsillo ya existe
            const pocket = await this.#model_pocket.create(data)
            return pocket
        } catch (error) {
            throw error
        }
    }

    async validateDuplicate(data){
        try {
            const { company, name } = (data || {})
            const pocket = await this.#model_pocket.findOne({
                name: { $regex: `^${name}$`, $options: "i" },
                company,
                isArchived: false
            })
            if( pocket ) throw new this.#HttpError(`Ya existe un bolsillo llamado (${name}).`, 400, 'DUPLICATE_POCKET')
        } catch (error) {
            throw error
        }
    }

}

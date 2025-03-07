module.exports = class UpdatePocket {
    constructor(){}

    #ValidatePocket = require('./ValidatePocket')
    #model_pocket = require('../../../../../database/models/Pocket')
    #HttpError = require('../../../../../classes/HttpError')
    #Validation = require('../../../../../classes/Validation')

    async exec(payload){
        try {
            const pocket_oid = this.#Validation.oid(payload.pocket_id, "El identificador del bolsillo es invalido.")
            const data = this.#ValidatePocket.validate(payload)
            const { company, created_by, ...pocket_data } = (data || {})

            await this.validateDuplicate({company, ...pocket_data}) // Valida si el bolsillo ya existe

            const pocket = await this.#model_pocket.findOneAndUpdate({ _id: pocket_oid, company
            },{ $set: pocket_data }, { new: true })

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
            .select({ name: 1 })
            .lean()

            if( pocket?.name !== name ){
                if( pocket ) throw new this.#HttpError(`Ya existe un bolsillo llamado (${name}).`, 400, 'DUPLICATE_POCKET')
            }
        } catch (error) {
            throw error
        }
    }

}

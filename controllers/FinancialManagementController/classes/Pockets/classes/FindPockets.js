module.exports = class FindPockets {
    constructor(){}

    #model_pocket = require('../../../../../database/models/Pocket')
    #model_movement = require('../../../../../database/models/Movement')
    #Validation = require('../../../../../classes/Validation')
    #isValidObjectId = require('mongoose').isValidObjectId
    #company_oid = null


    async exec(payload){
        try {
            const { company_id, pocket_id } = payload
            const isValidPocketId = this.#isValidObjectId(pocket_id)
            this.#company_oid = this.#Validation.oid(company_id, "El identificador de la empresa es invalido.")

            if( isValidPocketId ){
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
            const { pocket_id, include_movements=false } = payload
            const pocket_oid = this.#Validation.oid(pocket_id, "El identificador del bolsillo es invalido.")

            const pocket = await this.#model_pocket.findOne({
                _id: pocket_oid,
                company: this.#company_oid
            })
            .select({ company: 0 })
            .lean()

            if( include_movements === true && pocket ){
                const movements = await this.#model_movement.find({
                    company: this.#company_oid,
                    $or: [
                        {target: pocket_oid},
                        {source: pocket_oid},
                    ]
                })
                .populate({ path: 'target', select: { name: 1, _id: 1 } })
                .populate({ path: 'source', select: { name: 1, _id: 1 } })
                .select({ target: 1, target_entity: 1, movement_type: 1, amount: 1, source: 1, source_entity: 1, isArchived: 1, created_by: 1, createdAt: 1 })
                .sort({ createdAt: -1 })
                .lean()
                movements.forEach(movement => {
                    movement.is_income = pocket._id.equals(movement?.target?._id)
                    delete movement.target_entity
                    delete movement.source_entity
                })
                pocket.movements = movements
            }

            return pocket
        } catch (error) {
            throw error
        }
    }

    async getAll(){
        try {
            const pockets = await this.#model_pocket.find({
                company: this.#company_oid,
                isArchived: false
            })
            .select({ company: 0, created_by: 0, updatedAt: 0 })
            .lean()
            return pockets
        } catch (error) {
            throw error
        }
    }
}
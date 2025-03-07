module.exports = class CommonMovements {
    constructor(){}

    #MovementEntities = [
        { name: require('../../../../database/models/Pocket').modelName, model: require('../../../../database/models/Pocket') },
        { name: require('../../../../database/models/Bank').modelName, model: require('../../../../database/models/Bank') }
    ]

    #HttpError = require('../../../../classes/HttpError')

    ValidateMovement = require('./classes/ValidateMovement')

    async HydrateMovement(payload){
        try {
            const { target=null, source=null, company=null } = (payload || {})
            let resp = null

            if( (target === null) || (source === null) ) throw new this.#HttpError('Las referencias de destino y origen son requeridas.', 400, 'VALIDATION_ERROR')
            
            let target_entity = null
            let source_entity = null

            for(const entity of this.#MovementEntities){
                const target_value = await entity.model.findOne({ _id: target, company }).select({ balance: 1, name: 1, isArchived: 1 }).lean()
                const source_value = await entity.model.findOne({ _id: source, company }).select({ balance: 1, name: 1, isArchived: 1 }).lean()

                if(target_value !== null){
                    target_entity = entity.name
                    payload.movement_info = {...(payload?.movement_info||{}), target_value} 
                }

                if(source_value !== null){
                    source_entity = entity.name
                    payload.movement_info = {...(payload?.movement_info||{}), source_value}
                }

            }

            if( target_entity === null ) throw new this.#HttpError('La referencia de destino no es valida.', 400, 'VALIDATION_ERROR')
            if( source_entity === null ) throw new this.#HttpError('La referencia de origen no es valida.', 400, 'VALIDATION_ERROR')

            return {...payload, target_entity, source_entity}
        } catch (error) {
            throw error
        }
    }
    
    async updateBalance(payload, config){
        try {
            const { session } = (config || {})
            const { target, target_entity, source, source_entity, movement_type, amount, company } = (payload || {})
            const target_model = this.#MovementEntities.find((entity) => entity?.name === target_entity)?.model || null
            const source_model = this.#MovementEntities.find((entity) => entity?.name === source_entity)?.model || null

            if( target_model === null ) throw new this.#HttpError('La referencia de destino no es valida.', 400, 'VALIDATION_ERROR')
            if( source_model === null ) throw new this.#HttpError('La referencia de origen no es valida.', 400, 'VALIDATION_ERROR')

            switch(movement_type){

                case 'transfer': // Traslados
                    await target_model.updateOne({
                        _id: target,
                        company
                    }, {
                        $inc: { balance: amount }
                    }, { session }) // ingresa el monto a la referencia de destino

                    await source_model.updateOne({
                        _id: source,
                        company
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen
                break

                default:
                    throw new this.#HttpError('El tipo de movimiento no es valido.', 400, 'VALIDATION_ERROR')
            }

        } catch (error) {
            
        }
    }
}

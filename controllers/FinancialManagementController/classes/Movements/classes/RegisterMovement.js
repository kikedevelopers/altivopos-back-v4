const CommonMovements = require("../CommonMovements")

module.exports = class RegisterMovement extends CommonMovements {
    constructor(props){
        super()
        const { session, isSessionExternal=false } = (props || {})
        this.session = session;
        this.isSessionExternal = isSessionExternal;
    }

    #HttpError = require('../../../../../classes/HttpError')
    #model_movement = require('../../../../../database/models/Movement')

    async exec(payload){
        let transactionCommitted = false
        if( this.session && (this.isSessionExternal === false) ) await this.session.startTransaction()
        try {
            let resp = null
            const data = this.ValidateMovement.validate(payload)
            const movement = await this.HydrateMovement(data)

            this.#validateInfo(movement)
            delete movement.movement_info

            const new_movement = await this.#registerMovement(movement)
            resp = new_movement
            await this.updateBalance(new_movement, { session: this.session })

            if( this.session && (this.isSessionExternal === false) ) {
                await this.session.commitTransaction()
                transactionCommitted = true
            }
            
            // Emitir evento para actualizar los datos en tiempo real después de un movimiento de capital
            if (movement.movement_type === 'capital' && movement.target_entity === 'Company') {
                const io = require('../../../../../socket')
                const Company = require('../../../../../database/models/Company')
                const updatedCompany = await Company.findOne({ _id: movement.target }).lean()
                
                if (io && typeof io.to === 'function' && updatedCompany) {
                    io.to(movement.company.toString()).emit('financial_management:update_company_movements_data', {
                        code: "COMPANY_MOVEMENTS_UPDATED",
                        message: "Actualizar información de la caja principal."
                    })
                }
            }
            
            return resp
        } catch (error) {
            // Solo abortar la transacción si no ha sido confirmada
            if( this.session && (this.isSessionExternal === false) && !transactionCommitted ) {
                await this.session.abortTransaction()
            }
            throw error
        } finally {
            if( this.session && (this.isSessionExternal === false) ) await this.session.endSession()
        }
    }

    async #registerMovement(movement){
        try {
            let new_movement = await this.#model_movement.create([movement], { session: this.session })
            new_movement = new_movement?.[0] || null
            return new_movement
        } catch (error) {
            throw error
        }
    }

    #validateInfo(payload){
        try {
            const { movement_info, amount, movement_type } = (payload || {})
            const { target_value, source_value } = (movement_info || {})

            /** Validar destino */

            if( target_value ){
                if( target_value.isArchived === true ) throw new this.#HttpError('La referencia de destino se encuentra archivada, por lo tanto no se puede realizar la operación.', 400, 'VALIDATION_ERROR')

                // if( ['ss'].some((type) => (type === movement_type)) ){
                //     if( amount > target_value.balance ) throw new this.#HttpError('El monto a transferir es mayor al saldo disponible en la referencia de destino.', 400, 'VALIDATION_ERROR')
                // }
            }

            if( source_value ){
                if( source_value.isArchived === true ) throw new this.#HttpError('La referencia de origen se encuentra archivada, por lo tanto no se puede realizar la operación.', 400, 'VALIDATION_ERROR')

                if( (movement_type !== "sale_payment") ){
                    if( (amount > source_value.balance) ) throw new this.#HttpError(`El monto a utilizar es mayor al saldo disponible en la referencia de origen (${source_value.name}).`, 400, 'VALIDATION_ERROR')
                }

            }

            // if(target_value.isArchived === true) throw new this.#HttpError('El destino no puede ser archivado.', 400, 'VALIDATION_ERROR')
            // if(source_value.isArchived === true) throw new this.#HttpError('El origen no puede ser archivado.', 400, 'VALIDATION_ERROR')
            
            
        } catch (error) {
            throw error
        }
    }
}
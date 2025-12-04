module.exports = class CommonMovements {
    constructor(props){
        const { session } = (props || {})
        this.session = session
    }

    #MovementEntities = [
        { name: require('../../../../database/models/Company').modelName, model: require('../../../../database/models/Company') },
        { name: require('../../../../database/models/Pocket').modelName, model: require('../../../../database/models/Pocket') },
        { name: require('../../../../database/models/Bank').modelName, model: require('../../../../database/models/Bank') },
        { name: require('../../../../database/models/VariableExpense').modelName, model: require('../../../../database/models/VariableExpense') },
        { name: require('../../../../database/models/Invoices').modelName, model: require('../../../../database/models/Invoices') },
        { name: require('../../../../database/models/Users').modelName, model: require('../../../../database/models/Users') },
        { name: require('../../../../database/models/Employees').modelName, model: require('../../../../database/models/Employees') },
        { name: require('../../../../database/models/EmployeeBox').modelName, model: require('../../../../database/models/EmployeeBox') },
        { name: 'Purchase', model: require('../../../../database/models/Purchases') }, // Añadir modelo Purchases para movimientos de pagos de compras
        { name: require('../../../../database/models/Customer').modelName, model: require('../../../../database/models/Customer') },
        { name: require('../../../../database/models/DeliveryShipping').modelName, model: require('../../../../database/models/DeliveryShipping') },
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
                const target_value = await entity.model.findOne({ _id: target }).session(this.session).select({ balance: 1, name: 1, isArchived: 1 }).lean()
                const source_value = await entity.model.findOne({ _id: source }).session(this.session).select({ balance: 1, name: 1, isArchived: 1 }).lean()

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
                    // Validar que la caja origen tenga suficiente balance
                    const source_entity_data = await source_model.findOne({ _id: source }).session(this.session).lean()
                    if (source_entity_data && source_entity_data.balance < amount) {
                        throw new this.#HttpError(`El monto a transferir (${amount}) es mayor al saldo disponible (${source_entity_data.balance}) en la caja origen.`, 400, 'INSUFFICIENT_BALANCE')
                    }

                    const update_target = await target_model.updateOne({
                        _id: target,
                        ...(target_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: amount }
                    }, { session }) // ingresa el monto a la referencia de destino

                    if( update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el movimiento, error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')

                    const update_source = await source_model.updateOne({
                        _id: source,
                        ...(source_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen
                    
                    if( update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el movimiento, error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')

                break

                case 'variable_expense': // Gastos variables
                    const expense_update_target = await target_model.updateOne({
                        _id: target,
                        ...(target_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de destino

                    if( expense_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el gasto: error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')

                    const expense_update_source = await source_model.updateOne({
                        _id: source,
                        ...(source_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen

                    if( expense_update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el gasto: error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')
                break

                case 'sale_payment': // Pago venta

                    const sale_payment_update_target = await target_model.updateOne({
                        _id: target,
                    }, {
                        $inc: { balance: amount }
                    }, { session }) // suma el monto a la referencia de destino

                    if( sale_payment_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el pago a la venta: error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')

                    const sale_payment_update_source = await source_model.updateOne({
                        _id: source,
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen

                    if( sale_payment_update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el pago a la venta: error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')
                break
                
                case 'purchase_payment': // Pago compra
                    // En el caso de pago de compra, se resta del origen (caja, banco, bolsillo) y se reduce el saldo de la compra
                    const purchase_payment_update_target = await target_model.updateOne({
                        _id: target,
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de destino (compra)

                    if( purchase_payment_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el pago a la compra: error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')

                    const purchase_payment_update_source = await source_model.updateOne({
                        _id: source,
                        ...(source_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen (caja, banco, bolsillo)

                    if( purchase_payment_update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el pago a la compra: error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')
                break
                
                case 'capital': // Registro de capital
                    // En el caso de registro de capital, se suma al destino (caja, banco, bolsillo) y se resta del origen (fuente de capital)
                    const capital_update_target = await target_model.updateOne({
                        _id: target,
                        ...(target_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: amount }
                    }, { session }) // suma el monto a la referencia de destino (caja, banco, bolsillo)

                    if( capital_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el registro de capital: error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')

                    const capital_update_source = await source_model.updateOne({
                        _id: source,
                        ...(source_model.modelName === 'Company' ? {} : { company }) // Si el modelo es de tipo Company no se le pasa la propiedad
                    }, {
                        $inc: { balance: -amount }
                    }, { session }) // resta el monto a la referencia de origen (fuente de capital)

                    if( capital_update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo realizar el registro de capital: error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')
                    
                    // Si el destino es la caja principal (Company), emitir un evento para actualizar los datos en tiempo real
                    if (target_entity === 'Company') {
                        const Company = require('../../../../database/models/Company');
                        const updatedCompany = await Company.findOne({ _id: target }).session(this.session).lean();
                        
                        // Emitir evento a través de socket para actualizar el frontend
                        if (this.session && this.session.socket) {
                            this.session.socket.emit('company_balance_updated', {
                                companyId: target,
                                newBalance: updatedCompany.balance,
                                movementType: 'capital'
                            });
                        }
                    }
                break

                case 'customer_refund': // Devolución al cliente (crea saldo a favor del cliente y descuenta de la caja/banco)
                    // Si el monto es 0, solo registrar referencia del movimiento sin afectar saldos
                    if (amount === 0) {
                        break
                    }

                    // Actualizar destino
                    if (target_model.modelName === 'Customer') {
                        const refund_update_target = await target_model.updateOne({
                            _id: target,
                            ...(target_model.modelName === 'Company' ? {} : { company })
                        }, {
                            $inc: { credit_wallet: amount }
                        }, { session })

                        if( refund_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo registrar la devolución al cliente: error al actualizar el saldo del cliente.', 400, 'VALIDATION_ERROR')
                    } else {
                        const refund_update_target = await target_model.updateOne({
                            _id: target,
                            ...(target_model.modelName === 'Company' ? {} : { company })
                        }, {
                            $inc: { balance: amount }
                        }, { session })

                        if( refund_update_target.modifiedCount === 0 ) throw new this.#HttpError('No se pudo registrar la devolución al cliente: error al actualizar el balance del destino.', 400, 'VALIDATION_ERROR')
                    }

                    // Actualizar origen (restar de la caja/banco/bolsillo/empresa)
                    const refund_update_source = await source_model.updateOne({
                        _id: source,
                        ...(source_model.modelName === 'Company' ? {} : { company })
                    }, {
                        $inc: { balance: -amount }
                    }, { session })

                    if( refund_update_source.modifiedCount === 0 ) throw new this.#HttpError('No se pudo registrar la devolución al cliente: error al actualizar el balance del origen.', 400, 'VALIDATION_ERROR')
                break

                default:
                    throw new this.#HttpError('El tipo de movimiento no es valido.', 400, 'VALIDATION_ERROR')

            }

        } catch (error) {
            throw error
        }
    }
} 

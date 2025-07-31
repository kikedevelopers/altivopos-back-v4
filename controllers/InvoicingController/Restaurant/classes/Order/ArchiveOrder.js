const HttpError = require('../../../../../classes/HttpError')


module.exports = class ArchiveOrder {
    constructor() {
            this.invoice_model = require('../../../../../database/models/Invoices');
            this.mongoose_types = require('mongoose').Types;
            const FindOrder = require('./FindOrders');
            this.GetOrder = new FindOrder({
                invoice_model: this.invoice_model
            });
            this.order = null
        }
    
        async exec({ order_id, company_id }) {
            try {
                if( this.mongoose_types.ObjectId.isValid(order_id) === false ) throw new HttpError('El identificador de la orden no es valido.', 400, 'INVALID_ID')
                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
                const order = await this.GetOrder.one({ order_id, company_id })
    
                if(  !order ) throw new HttpError('La orden no se encuentra registrada.', 404, 'NOT_FOUND')
    
                const { isArchived } = order
    
                if( isArchived === true ) {
                    await this.toRecover({ order_id, company_id })
                }else{
                    await this.toArchive({ order_id, company_id })
                }
                return this.order
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ order_id, company_id }) {
            try {
                this.order = await this.invoice_model.findOneAndUpdate({
                    _id: order_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: true
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
            } catch (error) {
                throw error
            }
        }
    
        async toRecover({ order_id, company_id }) {
            try {
                this.order = await this.invoice_model.findOneAndUpdate({
                    _id: order_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: false
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
            } catch (error) {
                throw error
            }
        }
        
        selectFields = { updatedAt: 0, company: 0 }
    }

const HttpError = require('../../../classes/HttpError')

module.exports = class ChangeCustomerStatus {
    constructor() {
        this.customer_model = require('../../../database/models/Customer');
        this.mongoose_types = require('mongoose').Types;
        this.GetCustomer = require('./GetCustomer')
        this.customer = null
    }

    async exec({ customer_id, company_id }) {
        try {
            if( this.mongoose_types.ObjectId.isValid(customer_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const getCustomer = new this.GetCustomer()
            const customer = await getCustomer.one({ customer_id, company_id })

            if(  !customer ) throw new HttpError('El cliente no se encuentra registrado.', 404, 'NOT_FOUND')

            const { isArchived } = customer

            if( isArchived === true ) {
                await this.toRecover({ customer_id, company_id })
            }else{
                await this.toArchive({ customer_id, company_id })
            }
            return this.customer
        } catch (error) {
            throw error
        }
    }
    
    async toArchive({ customer_id, company_id }) {
        try {
            this.customer = await this.customer_model.findOneAndUpdate({
                _id: customer_id,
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

    async toRecover({ customer_id, company_id }) {
        try {
            this.customer = await this.customer_model.findOneAndUpdate({
                _id: customer_id,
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
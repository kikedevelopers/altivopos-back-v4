module.exports = class GetCustomer {
    constructor(){
        this.customer_model = require('../../../database/models/Customer');
        this.mongoose_types = require('mongoose').Types;
    }

    async all({ company_id, archived=0 }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
    
            const customers = await this.customer_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

            return customers
        } catch (error) {
            throw error
        }
    }

    async one({ company_id, customer_id, isArchived }){
        try {
            if( this.mongoose_types.ObjectId.isValid(customer_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            
            console.log({
                _id: customer_id,
                company: company_id,
            })

            const customer = await this.customer_model.findOne({
                _id: customer_id,
                company: company_id,
                ...this.isArchived(isArchived),
            })
            .select({ updatedAt: 0, company: 0 })
            .lean()

            return customer
        } catch (error) {
            throw error
        }
    }

    async pos({ company_id }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')

            const customers = await this.customer_model.find({
                company: company_id,
                isArchived: false,
            })
            .select({ name: 1, balance: 1 })
            .sort({ createdAt: -1 })
            .lean()

            return customers
        } catch (error) {
            throw error
        }
    }

    isArchived(value){
        if( (value === "0") || (value === 0) ) return {isArchived: false}
        if( (value === "1") || (value === 1) ) return {isArchived: true}
        return {}
    }
}
module.exports = class GetProvider {
    constructor(){
        this.provider_model = require('../../../database/models/Provider');
        this.mongoose_types = require('mongoose').Types;
    }

    async all({ company_id, archived=0 }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
            const providers = await this.provider_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

            return providers
        } catch (error) {
            throw error
        }
    }

    async one({ company_id, provider_id, isArchived }){
        try {
            if( this.mongoose_types.ObjectId.isValid(provider_id) === false ) throw new HttpError('El identificador del proveedor no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const provider = await this.provider_model.findOne({
                _id: provider_id,
                company: company_id,
                ...this.isArchived(isArchived),
            })
            .select({ updatedAt: 0, company: 0 })
            .lean()

            return provider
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
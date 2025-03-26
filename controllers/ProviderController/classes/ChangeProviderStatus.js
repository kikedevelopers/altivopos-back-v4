const HttpError = require('../../../classes/HttpError')

module.exports = class ChangeProviderStatus {
    constructor() {
        this.provider_model = require('../../../database/models/Provider');
        this.mongoose_types = require('mongoose').Types;
        this.GetProvider = require('./GetProvider')
        this.provider = null
    }

    async exec({ provider_id, company_id }) {
        try {
            if( this.mongoose_types.ObjectId.isValid(provider_id) === false ) throw new HttpError('El identificador del proveedor no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const getProvider = new this.GetProvider()
            const provider = await getProvider.one({ provider_id, company_id })

            if(  !provider ) throw new HttpError('El proveedor no se encuentra registrado.', 404, 'NOT_FOUND')

            const { isArchived } = provider

            if( isArchived === true ) {
                await this.toRecover({ provider_id, company_id })
            }else{
                await this.toArchive({ provider_id, company_id })
            }
            return this.provider
        } catch (error) {
            throw error
        }
    }
    
    async toArchive({ provider_id, company_id }) {
        try {
            this.provider = await this.provider_model.findOneAndUpdate({
                _id: provider_id,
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

    async toRecover({ provider_id, company_id }) { 
        try {
            this.provider = await this.provider_model.findOneAndUpdate({
                _id: provider_id,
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
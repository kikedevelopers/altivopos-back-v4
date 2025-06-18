const HttpError = require('../../../classes/HttpError')

module.exports = class GetPackaging {
    constructor() {
        this.packaging_model = require('../../../database/models/Packaging');
        this.mongoose_types = require('mongoose').Types;
        this.packaging = null
    }

    async all({ company_id, archived=0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const packaging = await this.packaging_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({ 
                    _id: 1, 
                    name: 1, 
                   value: 1 
                })
                .lean()

            return packaging
        } catch (error) {
            throw error
        }
    }

    isArchived(value){
        if( (value === "0") || (value === 0) ) return {isArchived: false}
        if( (value === "1") || (value === 1) ) return {isArchived: true}
        return {}
    }

    async one({ packaging_id, company_id, archived=0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(packaging_id) === false) throw new HttpError('El identificador del embalaje no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const packaging = await this.packaging_model.findOne({
                _id: packaging_id,
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1,
                    value: 1,
                    isArchived: 1,
                    createdAt: 1,
                    updatedAt: 1
                })
                .lean()

            return packaging
        } catch (error) {
            throw error
        }
    }
}
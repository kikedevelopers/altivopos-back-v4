const HttpError = require("../../../classes/HttpError");

module.exports = class GetHulier {
    constructor(){
        this.Haulier = require("../../../database/models/Hauliers");
        this.mongoose_types = require('mongoose').Types;
    }

  async all({ company_id, archived=0 }) {
    try {
        if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        const hauliers = await this.Haulier.find({
            company: company_id,
            ...this.isArchived(archived)
        }).select({
                _id: 1,
                name: 1,
            }).lean()
        return hauliers
    } catch (error) {
        throw error
    }
}

    async one({ company_id, hulier_id, archived=0 }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(hulier_id) === false) throw new HttpError('El identificador del hulier no es valido.', 400, 'INVALID_ID')
            const haulier = await this.Haulier.findOne({
                _id: hulier_id,
                company: company_id,
                ...this.isArchived(archived)
            })
                .select({
                    _id: 1,
                    name: 1
                })
                .lean()
            return haulier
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
    
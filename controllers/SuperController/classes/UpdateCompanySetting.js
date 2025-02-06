module.exports = class UpdateCompanySetting{
    constructor({ company_id }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company_config= require('../../../database/models/CompanyConfig');
        this.company_id = company_id;
    }

    async updatePointOfSaleType({ company_id, type_point_of_sale }){
        try {
            const company_oid = this.#company_oid(company_id)
            const resp = await this.model_company_config.findOneAndUpdate({ company: company_oid },
                { $set: {
                    pos: type_point_of_sale
                }
            }, { new: true })
            .select({ company: 0, updatedAt: 0 })
            .populate({ path: 'pos' })
            .lean()
            return resp
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id){
        const company_oid = this.company_id || company_id
        if( this.isValidObjectId(company_oid) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }
}
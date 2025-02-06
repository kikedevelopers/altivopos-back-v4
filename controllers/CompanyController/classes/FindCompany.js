module.exports = class FindCompany {
    constructor({ company_id }) {
        this.company_id = company_id;
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company = require('../../../database/models/Company');
        this.model_company_config = require('../../../database/models/CompanyConfig');
    }

    async getConfig(company_id){
        try {
            const company_oid = this.#company_oid(company_id);
            const config = await this.model_company_config.findOne({ company: company_oid })
                .select({ updatedAt: 0, })
                .populate({ path: 'company', select: { name: 1 } })
                .populate({ path: 'pos' })
                .lean()
            return config
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id) {
        const company_oid = this.company_id || company_id
        if( this.isValidObjectId(company_oid) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }
}
module.exports = class FindCompany {

    constructor({ company_id }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company= require('../../../database/models/Company');
        this.model_company_config= require('../../../database/models/CompanyConfig');
        this.company_id = company_id;
    }

    async one(company_id){
        try {
            const company_oid = this.#company_oid(company_id)
            const company = await this.model_company.findOne({ _id: company_oid })
                .select({ updatedAt: 0 })
                .lean()
            return company
        } catch (error) {
            throw error
        }
    }

    async getConfig({company_id, include_data}){
        try {
            let resp = null
            const company_oid = this.#company_oid(company_id)
         
            const config = await this.model_company_config.findOne({ company: company_oid })
                .select({ updatedAt: 0, company: 0 })
                .populate({ path: 'pos' })
                .lean()

            resp = config;

            const include_company_data = ['1', 1, true, 'true'].includes(include_data)
            if( include_company_data === true ){

                const company = await this.one(company_oid)
                resp = company
                resp = { ...resp, config }
            }
            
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
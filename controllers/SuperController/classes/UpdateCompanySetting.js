module.exports = class UpdateCompanySetting{
    constructor({ company_id }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company_config= require('../../../database/models/CompanyConfig');
        this.company_id = company_id;
    }

    async updatePointOfSaleType({ company_id, type_point_of_sale, user }){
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

    async updateTipPercentage({ company_id, tip_percentage }){
        try {
            const company_oid = this.#company_oid(company_id)
            const value = Number(tip_percentage)
            if (Number.isNaN(value) || value < 0 || value > 100) {
                throw new this.HttpError('Parámetro inválido.', 400, 'INVALID_PARAM')
            }
            const resp = await this.model_company_config.findOneAndUpdate(
                { company: company_oid },
                { $set: { tip_percentage: value } },
                { new: true }
            )
            .select({ company: 0, updatedAt: 0 })
            .lean()
            return resp
        } catch (error) {
            throw error
        }
    }

    async toggleElectronicBillingMode({ company_id }){
        try {
            const company_oid = this.#company_oid(company_id)
            const config = await this.model_company_config.findOne({ company: company_oid }).select({ is_electronic_billing_active: 1 })
            if( !config ) throw new this.HttpError('No se ha encontrado la configuración del negocio.', 404, 'NOT_FOUND')
            config.is_electronic_billing_active = !Boolean(config?.is_electronic_billing_active)
            await config.save()
            return config
        } catch (error) {
            throw error
        }
    }

    async updateEnforceCustomerCredit({ company_id, enforce_customer_credit }){
        try {
            const company_oid = this.#company_oid(company_id)
            if (typeof enforce_customer_credit !== 'boolean') throw new this.HttpError('Parámetro inválido.', 400, 'INVALID_PARAM')
            const resp = await this.model_company_config.findOneAndUpdate(
                { company: company_oid },
                { $set: { enforce_customer_credit } },
                { new: true }
            )
            .select({ company: 0, updatedAt: 0 })
            .lean()
            return resp
        } catch (error) {
            throw error
        }
    }

    async updateChurnRisk({ company_id, low_max_days, medium_min_days, high_min_days }){
        try {
            const company_oid = this.#company_oid(company_id)
            const toNumber = (v) => {
                const n = Number(v)
                if (Number.isNaN(n) || n < 0) throw new this.HttpError('Parámetros de riesgo inválidos.', 400, 'INVALID_PARAM')
                return n
            }
            const low = toNumber(low_max_days)
            const med = toNumber(medium_min_days)
            const high = toNumber(high_min_days)
            const resp = await this.model_company_config.findOneAndUpdate(
                { company: company_oid },
                { $set: { churn_risk: { low_max_days: low, medium_min_days: med, high_min_days: high } } },
                { new: true }
            )
            .select({ company: 0, updatedAt: 0 })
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
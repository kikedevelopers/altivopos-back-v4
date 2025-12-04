module.exports = class GetDelivery {
    constructor(){
        this.delivery_model = require('../../../database/models/Delivery')
        this.Validation = require('../../../classes/Validation')
    }

    async all(payload) {
        try {
            let { company_id, q } = (payload || {})
            company_id = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
            const filter = { company: company_id, isArchived: false }
            if (q && String(q).trim()) {
                filter.name = { $regex: String(q).trim(), $options: 'i' }
            }
            const rows = await this.delivery_model.find(filter).select({ name: 1, balance: 1 }).sort({ name: 1 }).lean()
            return rows
        } catch (error) { throw error }
    }

    async one(payload) {
        try {
            let { company_id, delivery_id } = (payload || {})
            company_id = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
            delivery_id = this.Validation.oid(delivery_id, 'El identificador del delivery es requerido.')
            const row = await this.delivery_model.findOne({ _id: delivery_id, company: company_id }).lean()
            return row
        } catch (error) { throw error }
    }
}
module.exports = class ArchivedDelivery {
    constructor(){
        this.delivery_model = require('../../../database/models/Delivery')
        this.Validation = require('../../../classes/Validation')
    }

    async exec(payload){
        try {
            let { company_id, delivery_id } = (payload || {})
            company_id = this.Validation.oid(company_id, 'El identificador de la empresa es requerido.')
            delivery_id = this.Validation.oid(delivery_id, 'El identificador del delivery es requerido.')
            const delivery = await this.delivery_model.findOne({ _id: delivery_id, company: company_id }).select({ isArchived: 1 }).lean()
            if (!delivery) return null
            const updated = await this.delivery_model.findOneAndUpdate({ _id: delivery_id, company: company_id }, {
                $set: { isArchived: !Boolean(delivery.isArchived) }
            }, { new: true }).select({ name: 1, isArchived: 1 }).lean()
            return updated
        } catch (error) { throw error }
    }
}
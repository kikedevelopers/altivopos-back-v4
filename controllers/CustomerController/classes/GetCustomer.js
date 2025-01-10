module.exports = class GetCustomer {
    constructor(){
        this.customer_model = require('../../../database/models/Customer');
    }

    async all({ company_id }){
        try {

            const customers = await this.customer_model.find({
                company: company_id,
                isArchived: false
            })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

            return customers
        } catch (error) {
            throw error
        }
    }

    async one({ company_id, customer_id }){
        try {

            const customer = await this.customer_model.findOne({
                _id: customer_id,
                company: company_id,
                isArchived: false
            })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

            return customer
        } catch (error) {
            throw error
        }
    }
}
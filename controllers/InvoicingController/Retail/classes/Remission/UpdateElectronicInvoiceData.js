module.exports = class UpdateElectronicInvoiceData {
    constructor({ session }){
        this.session = session
    }

    #invoice_model = require('../../../../../database/models/Invoices')

    async exec(payload=null){
        try {
            const { invoice_id, company_id, ...data } = (payload || {})
            const update_results = await this.#invoice_model.findOneAndUpdate({ _id: invoice_id, company: company_id, }, {
                $set: {
                    electronic_document: data
                }
            }, { new: true, session: this.session })
            .lean()
            return update_results
        } catch (error) {
            throw error
        }
    }

}
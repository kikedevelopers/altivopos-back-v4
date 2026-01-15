module.exports = class FindQuotes {
    constructor({ company_id, quote_id }){
        this.company_id = company_id
        this.quote_id = quote_id
    }

    #invoice_models = require('../../../../../database/models/Invoices')
    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')

    async one({ company_id, quote_id }){
        try {
            const company_oid = this.#company_oid(company_id)
            const quote_oid = this.#quote_oid(quote_id)

            const quote = await this.#invoice_models.findOne({ _id: quote_oid, company: company_oid, invoice_type: "quote" })
                .populate({
                    path: 'customer',
                    select: { name: 1, email: 1, phone_number: 1, address: 1, business_name: 1, balance: 1, has_credit_enabled: 1, credit_limit: 1, document_number: 1 }
                })
                .populate({
                    path: 'invoice_lines',
                    select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
                })
                .populate({
                    path: 'table',
                    select: { name: 1 }
                })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return quote
        } catch (error) {
            throw error
        }
    }

    async getRetailQuotes({ company_id }){
        try {
            const company_oid = this.#company_oid(company_id)

            const quotes = await this.#invoice_models.find({
                company: company_oid,
                invoice_type: 'quote',
                isArchived: false,
            })
            .populate({
                path: "customer",
                select: { name: 1 }
            })
            .sort({ createdAt: -1 })
            .select({ invoice_type: 1, quote_number: 1, subtotal: 1, discount: 1, total: 1, balance: 1, created_by: 1, createdAt: 1, isArchived: 1 })
            .lean()

            return quotes
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id){
        const company_oid = company_id || this.company_id
        if( (this.#isValidObjectId(company_oid) === false) ){
            throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        }
        return company_oid
    }

    #quote_oid(quote_id){
        const quote_oid = quote_id || this.quote_id
        if( (this.#isValidObjectId(quote_oid) === false) ){
            throw new this.#HttpError("El identificador de la cotización es requerido.", 400, 'VALIDATION_ERROR')
        }
        return quote_oid
    }
}

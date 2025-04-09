module.exports = class Invoicing {
    constructor(){}

    static async invoiceDetails(payload, config){
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const mongoose = require('mongoose')
        try {
            let { invoice_id, company_id } = (payload || {})
            const { extend_filters={}, session } = (config || {})

            invoice_id = Validation.oid(invoice_id, "El identificador de la factura es requerido.")
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")

            const invoice = await InvoiceModel.findOne({
                _id: invoice_id,
                company: company_id,
                ...extend_filters
            })
            .select({ updatedAt: 0 })
            .populate({
                path: "company",
                select: { name: 1 }
            })
            .populate({
                path: "invoice_lines",
                select: { item_id: 1, name: 1, cost: 1,  total: 1, subtotal: 1, profit: 1, margin: 1, invoiced_quantity: 1, observation: 1, item_totals: 1, pos_config: 1 }
            })
            .populate({
                path: "invoice_payments",
                select: { means_of_payment: 1, payment_channel: 1, amount: 1,  payment_received: 1, registered_by: 1, isArchived: 1, createdAt: 1 }
            })
            .session(session)
            .lean()

            if( mongoose.isValidObjectId(invoice?._id) === false ) throw new HttpError("No se encontró una factura.", 400)

            if( mongoose.isValidObjectId(invoice?.customer?._id) === false ){ // Añadir consumidor final si no tiene cliente
                invoice.customer = {
                    name: "CONSUMIDOR FINAL",
                    identification_number: 222222222222
                }
            }

            return invoice
        } catch (error) {
            throw error
        }
    }
}
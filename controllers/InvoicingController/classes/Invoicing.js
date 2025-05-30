const { round } = require('lodash')

module.exports = class Invoicing {
    constructor(){}

    static async invoiceDetails(payload, config){
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const mongoose = require('mongoose')
        const redis = require('../../../classes/Redis')
        let { invoice_id, company_id } = (payload || {})
        const REDIS_KEY_INVOICE_DATA = `invoice_data_${company_id}:${invoice_id}`

        try {
            const { extend_filters={}, projection, session } = (config || {})

            invoice_id = Validation.oid(invoice_id, "El identificador de la factura es requerido.")
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")


            const invoice_data = await redis.get(REDIS_KEY_INVOICE_DATA)

            if( invoice_data ){
                return invoice_data
            }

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
            .populate({
                path: "customer",
                select: { _id: 1, name: 1, email: 1, phone_number: 1, address: 1 }
            })
            .select(projection)
            .session(session)
            .lean()

            if( mongoose.isValidObjectId(invoice?._id) === false ) throw new HttpError("No se encontró una factura.", 400)
console.log(invoice?.customer?._id)
            if( mongoose.isValidObjectId(invoice?.customer?._id) === false ){ // Añadir consumidor final si no tiene cliente
                invoice.customer = {
                    name: "CONSUMIDOR FINAL",
                    identification_number: 222222222222
                }
            }

            await redis.set(REDIS_KEY_INVOICE_DATA, invoice, 300) // 5 minutos

            return invoice
        } catch (error) {
            throw error
        }finally{
            // Descomentar solo para pruebas
            // await redis.delete(REDIS_KEY_INVOICE_DATA)
        }
    }
    

    static async groupReport(payload){
        
    }

    static async salesReport(payload){
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const dayjs = require('dayjs')
        const _ = require('lodash')

        try {
            let { company_id, invoice_type, min_date, max_date, group_by, } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")

            const query_invoice_type = (invoice_type !== undefined) ?
                ["order", "remission"].some((type) => type === invoice_type) ? {invoice_type} : (() => { throw new HttpError(`invoice_type: ${invoice_type} no valido.`) })()
                :
                undefined

            const query_date_range = {
                createdAt: {
                    $gte: dayjs(min_date, "DD-MM-YYYY").startOf("day").toDate(),
                    $lte: dayjs(max_date, "DD-MM-YYYY").endOf("day").toDate(),
                }
            }

            const query = {
                company: company_id,
                ...query_invoice_type,
                isArchived: false,
                ...query_date_range,
            }

            let invoices = await InvoiceModel.find(query)
            .select({ created_by: 1, customer: 1, order_number: 1, remission_number: 1, invoice_lines: 1, balance: 1, electronic_document: 1, createdAt: 1 })
            .populate({
                path: "invoice_lines",
                select: { item_totals: 1 }
            })
            .sort({ createdAt: -1 })
            .lean()

            if( (group_by === "date") ){
                invoices = _.groupBy(invoices, (invoice) => {
                    return dayjs(invoice.createdAt).format("MM-DD-YYYY")
                })
                let new_array = []
                Object.keys(invoices).forEach((key, index) => {
                    invoices[key] = Invoicing.detailReport(invoices[key])
                    delete invoices[key].results
                    new_array.push({...invoices[key], date: key, _id: (index+1)})
                })
                invoices = new_array
            }else{
                invoices = invoices.map((item) => {
                    const invoice_lines = (item?.invoice_lines || [])
                    delete item.invoice_lines
        
                    item.total = invoice_lines.reduce((acc, line) => (acc+(line?.item_totals?.total || 0)),0)
                    item.profit = invoice_lines.reduce((acc, line) => (acc+(line?.item_totals?.profit || 0)),0)
                    item.margin = round(((item.profit/item.total)*100), 2)
        
                    item.customer = Boolean((item?.customer?._id)) ? item.customer : { name: "CONSUMIDOR FINAL" }
        
                    return item
                })
            }

            return invoices
        } catch (error) {
            throw error
        }
    }

    static detailReport(invoices=[]){
        return invoices.reduce((acc, item) => {
            const invoice_lines = (item?.invoice_lines || [])
            delete item.invoice_lines

            acc.length += 1
            acc.total += invoice_lines.reduce((acc, line) => (acc+(line?.item_totals?.total || 0)),0)
            acc.profit += invoice_lines.reduce((acc, line) => (acc+(line?.item_totals?.profit || 0)),0)
            acc.margin = round(((acc.profit/acc.total)*100), 2)
            
            item.customer = Boolean((item?.customer?._id)) ? item.customer : { name: "CONSUMIDOR FINAL" }

            acc.results.push(item)

            return acc
        }, { length: 0, total: 0, profit: 0, margin: 0, results: [] })
    }
}
const { round } = require('lodash')

module.exports = class Invoicing {
    constructor(){}

    static async invoiceDetails(payload, config){
        const InvoiceModel = require('../../../database/models/Invoices')
        const VariantRecipeModel = require('../../../database/models/VariantRecipes')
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
                select: { item_id: 1, name: 1, cost: 1,  total: 1, subtotal: 1, profit: 1, margin: 1, invoiced_quantity: 1, observation: 1, item_totals: 1, pos_config: 1, recipe: 1 }
            })
            .populate({
                path: "invoice_payments",
                select: { means_of_payment: 1, payment_channel: 1, amount: 1,  payment_received: 1, registered_by: 1, isArchived: 1, createdAt: 1 }
            })
            .populate({
                path: "customer",
                select: { _id: 1, name: 1, email: 1, phone_number: 1, address: 1 }
            })
            .populate({
                path: "table",
                select: { name: 1 }
            })
            .select(projection)
            .session(session)
            .lean()

            if( mongoose.isValidObjectId(invoice?._id) === false ) throw new HttpError("No se encontró una factura.", 400)

            if( mongoose.isValidObjectId(invoice?.customer?._id) === false ){ // Añadir consumidor final si no tiene cliente
                invoice.customer = {
                    name: "CONSUMIDOR FINAL",
                    identification_number: 222222222222
                }
            }
            
            // Recalcular el balance correctamente como total - totalPayments
            const totalPayments = (invoice.invoice_payments || []).reduce(
                (sum, payment) => payment.isArchived ? sum : sum + (payment.amount || 0), 0
            )
            const calculatedBalance = Math.max(0, invoice.total - totalPayments)
            
            // Verificar si hay una discrepancia entre el balance calculado y el almacenado
            if (Math.abs(calculatedBalance - invoice.balance) > 0.01) {
                console.log(`Corrigiendo discrepancia en el balance para factura ${invoice_id}: Balance almacenado ${invoice.balance}, Balance recalculado ${calculatedBalance}`)
                
                // Actualizar el balance en la base de datos
                await InvoiceModel.updateOne(
                    { _id: invoice_id },
                    { $set: { balance: calculatedBalance } }
                )
                
                // Actualizar el balance en el objeto de respuesta
                invoice.balance = calculatedBalance
            }

            // Recolectar todos los IDs de recetas variantes de todas las líneas de factura
            const variantRecipeIds = [];
            if (invoice && invoice.invoice_lines && invoice.invoice_lines.length > 0) {
                invoice.invoice_lines.forEach(line => {
                    if (line.recipe && line.recipe.length > 0) {
                        line.recipe.forEach(recipe => {
                            if (recipe._id) {
                                variantRecipeIds.push(recipe._id);
                            }
                        });
                    }
                });
            }

            // Si hay IDs de recetas variantes, buscarlas con sus items populados
            if (variantRecipeIds.length > 0) {
                // Asegurarnos de que estamos usando ObjectId para la búsqueda
                const objectIdRecipeIds = variantRecipeIds.map(id => {
                    try {
                        return mongoose.Types.ObjectId(id);
                    } catch (e) {
                        console.log('Error convirtiendo ID:', id, e.message);
                        return id; // Devolver el ID original si no se puede convertir
                    }
                });
                
                const variantRecipes = await VariantRecipeModel.find({
                    _id: { $in: objectIdRecipeIds }
                })
                .populate({
                    path: 'items',
                    select: { name: 1, _id: 1 }
                })
                .select({ _id: 1, name: 1, items: 1 })
                .lean();
                
                // Verificar que los items se estén cargando correctamente
                console.log('Variant Recipes con items:', JSON.stringify(variantRecipes, null, 2))

                // Crear un mapa para acceso rápido
                const recipeMap = {};
                variantRecipes.forEach(recipe => {
                    recipeMap[recipe._id] = recipe;
                });

                // Agregar la información completa de las recetas variantes a las líneas de factura
                invoice.invoice_lines.forEach(line => {
                    if (line.recipe && line.recipe.length > 0) {
                        line.variant_recipes = line.recipe.map(recipe => {
                            return recipeMap[recipe._id] || recipe;
                        });
                    }
                });
            }
            
            await redis.set(REDIS_KEY_INVOICE_DATA, invoice, 300) // 5 minutos


            return invoice
        } catch (error) {
            throw error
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

    static async creditReport(payload){
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        try {
            let { company_id, min_date, max_date } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")

            // Set default date range if not provided (last 30 days)
            const endDate = max_date ? dayjs(max_date, "DD-MM-YYYY").endOf("day").toDate() : dayjs().endOf("day").toDate()
            const startDate = min_date ? dayjs(min_date, "DD-MM-YYYY").startOf("day").toDate() : dayjs().subtract(30, 'day').startOf("day").toDate()

            // Find all credit invoices within date range
            const creditInvoices = await InvoiceModel.find({
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false,
                createdAt: { $gte: startDate, $lte: endDate }
            })
            .populate({
                path: 'customer',
                select: 'name identification_number'
            })
            .populate({
                path: 'created_by',
                select: 'name'
            })
            .populate({
                path: 'invoice_payments',
                match: { isArchived: false },
                select: 'amount'
            })
            .sort({ createdAt: -1 })
            .lean()

            // Process each invoice to calculate payments and status
            const processedInvoices = creditInvoices.map(invoice => {
                const totalPayments = (invoice.invoice_payments || []).reduce((sum, payment) => sum + (payment.amount || 0), 0)
                const balance = Math.max(0, invoice.total - totalPayments)
                const isOverdue = invoice.credit_info?.expiration_date 
                    ? dayjs().isAfter(dayjs(invoice.credit_info.expiration_date), 'day')
                    : false
                
                return {
                    _id: invoice._id,
                    customer: invoice.customer || { name: 'CONSUMIDOR FINAL' },
                    invoice_number: invoice.order_number || invoice.remission_number,
                    total: invoice.total,
                    payments: totalPayments,
                    balance: balance,
                    seller: invoice.created_by?.name || 'SIN VENDEDOR',
                    due_date: invoice.credit_info?.expiration_date 
                        ? dayjs(invoice.credit_info.expiration_date).format('DD-MM-YYYY')
                        : 'SIN FECHA',
                    is_overdue: isOverdue,
                    invoice_date: dayjs(invoice.createdAt).format('DD-MM-YYYY hh:mm A')
                }
            })

             // Calculate summary statistics
             const totalCredit = processedInvoices.reduce((sum, inv) => sum + inv.total, 0)
             const totalPayments = processedInvoices.reduce((sum, inv) => sum + inv.payments, 0)
             const totalPending = processedInvoices.reduce((sum, inv) => sum + inv.balance, 0)
             const overdueCount = processedInvoices.filter(inv => inv.is_overdue).length
             const currentCount = processedInvoices.length - overdueCount

             return {
                summary: {
                    total_credit: totalCredit,
                    total_payments: totalPayments,
                    total_pending: totalPending,
                    total_invoices: processedInvoices.length,
                    overdue_invoices: overdueCount,
                    current_invoices: currentCount
                },
                invoices: processedInvoices.map(invoice => ({
                    ...invoice,
                    due_date: invoice.is_overdue ? `${invoice.due_date} VENCIDO` : invoice.due_date,
                    // Remove internal fields
                    is_overdue: undefined
                }))
            }
            
        } catch (error) {
            throw error
        }
    }
}
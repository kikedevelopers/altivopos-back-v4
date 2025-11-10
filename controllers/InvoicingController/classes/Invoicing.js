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
                
                // Actualizar el balance en la base de datos
                await InvoiceModel.updateOne(
                    { _id: invoice_id },
                    { $set: { balance: calculatedBalance } }
                )
                
                // Actualizar el balance en el objeto de respuesta
                invoice.balance = calculatedBalance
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
            let { company_id, invoice_type, min_date, max_date, group_by, filter_user_id } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            // Validar opcionalmente el vendedor/creador si se envía
            if (filter_user_id) {
                filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            }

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
                ...(filter_user_id ? { $or: [ { created_by: filter_user_id }, { 'created_by._id': filter_user_id } ] } : {}),
            }

            let invoices = await InvoiceModel.find(query)
            .select({ created_by: 1, customer: 1, order_number: 1, remission_number: 1, invoice_lines: 1, balance: 1, electronic_document: 1, createdAt: 1 })
            .populate({
                path: "invoice_lines",
                select: { item_totals: 1 }
            })
            .populate({
                path: "customer",
                select: { name: 1, _id: 1 }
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
            let { company_id, min_date, max_date, filter_user_id, customer_id } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            if (filter_user_id) {
                filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            }
            if (customer_id) {
                customer_id = Validation.oid(customer_id, "El identificador del cliente no es válido.")
            }

            // Set default date range if not provided (last 30 days)
            // Si se está filtrando por customer_id y no se proporcionan fechas, no aplicar filtro de fechas
            let endDate = null
            let startDate = null
            
            if (max_date || min_date || !customer_id) {
                endDate = max_date ? dayjs(max_date, "DD-MM-YYYY").hour(23).minute(59).second(59).millisecond(999).toDate() : dayjs().hour(23).minute(59).second(59).millisecond(999).toDate()
                startDate = min_date ? dayjs(min_date, "DD-MM-YYYY").hour(0).minute(0).second(0).millisecond(0).toDate() : dayjs().subtract(30, 'day').hour(0).minute(0).second(0).millisecond(0).toDate()
            }

            // Find all credit invoices within date range
            const creditInvoices = await InvoiceModel.find({
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false,
                ...(startDate && endDate ? { createdAt: { $gte: startDate, $lte: endDate } } : {}),
                ...(filter_user_id ? { $or: [ { created_by: filter_user_id }, { 'created_by._id': filter_user_id } ] } : {}),
                ...(customer_id ? { customer: customer_id } : {}),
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

    static async customerCreditSummary(payload){
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        try {
            let { company_id, customer_id } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            customer_id = Validation.oid(customer_id, "El identificador del cliente es requerido.")

            // Find all credit invoices for the specific customer
            const creditInvoices = await InvoiceModel.find({
                company: company_id,
                customer: customer_id,
                'credit_info.is_credit': true,
                isArchived: false,
            })
            .populate({
                path: 'invoice_payments',
                match: { isArchived: false },
                select: 'amount'
            })
            .lean()

            // Calculate totals
            let totalCredit = 0;
            let totalPayments = 0;
            let totalPending = 0;
            let overdueCount = 0;

            creditInvoices.forEach(invoice => {
                const invoicePayments = (invoice.invoice_payments || []).reduce((sum, payment) => sum + (payment.amount || 0), 0)
                const balance = Math.max(0, invoice.total - invoicePayments)
                const isOverdue = invoice.credit_info?.expiration_date 
                    ? dayjs().isAfter(dayjs(invoice.credit_info.expiration_date), 'day')
                    : false

                totalCredit += invoice.total;
                totalPayments += invoicePayments;
                totalPending += balance;
                if (isOverdue && balance > 0) {
                    overdueCount++;
                }
            });

            return {
                total_credit: totalCredit,
                total_payments: totalPayments,
                total_pending: totalPending,
                total_invoices: creditInvoices.length,
                overdue_invoices: overdueCount,
                current_invoices: creditInvoices.length - overdueCount
            }
            
        } catch (error) {
            throw error
        }
    }

    static async customerPurchaseReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)

        try {
            let { company_id, min_date, max_date } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")

            // Parse dates
            const parseDate = (date) => {
                if (!date) return null;
                const parsed = dayjs(date, "DD-MM-YYYY", true);
                if (parsed.isValid()) {
                    return parsed.hour(0).minute(0).second(0).millisecond(0).toDate();
                }
                return null;
            };

            const startDate = min_date ? parseDate(min_date) : dayjs().subtract(30, 'day').hour(0).minute(0).second(0).millisecond(0).toDate();
            const endDate = max_date ? parseDate(max_date) : dayjs().hour(23).minute(59).second(59).millisecond(999).toDate();

            if (max_date && parseDate(max_date)) {
                endDate.setHours(23, 59, 59, 999);
            }

            // Aggregate customers with their purchase data
            const customerData = await InvoiceModel.aggregate([
                {
                    $match: {
                        company: company_id,
                        customer: { $exists: true, $ne: null },
                        isArchived: false,
                        createdAt: {
                            $gte: startDate,
                            $lte: endDate
                        }
                    }
                },
                {
                    $group: {
                        _id: "$customer",
                        total_invoices: { $sum: 1 },
                        total_amount: { $sum: "$total" },
                        last_purchase: { $max: "$createdAt" },
                        first_purchase: { $min: "$createdAt" }
                    }
                },
                {
                    $lookup: {
                        from: "customers",
                        localField: "_id",
                        foreignField: "_id",
                        as: "customer_info"
                    }
                },
                {
                    $unwind: "$customer_info"
                },
                {
                    $project: {
                        _id: 1,
                        name: "$customer_info.name",
                        address: "$customer_info.address",
                        phone_number: "$customer_info.phone_number",
                        email: "$customer_info.email",
                        total_invoices: 1,
                        total_amount: 1,
                        last_purchase: 1,
                        first_purchase: 1
                    }
                },
                {
                    $sort: { total_amount: -1 }
                }
            ]);

            // Calculate summary statistics
            const summary = {
                total_customers: customerData.length,
                total_invoices: customerData.reduce((sum, customer) => sum + customer.total_invoices, 0),
                total_amount: customerData.reduce((sum, customer) => sum + customer.total_amount, 0),
                average_per_customer: customerData.length > 0 
                    ? customerData.reduce((sum, customer) => sum + customer.total_amount, 0) / customerData.length 
                    : 0
            };

            return {
                customers: customerData,
                summary
            };

        } catch (error) {
            throw error
        }
    }

    static async customerPurchaseDetail(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)

        try {
            let { company_id, customer_id, min_date, max_date } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            customer_id = Validation.oid(customer_id, "El identificador del cliente es requerido.")

            // Parse dates
            const parseDate = (date) => {
                if (!date) return null;
                const parsed = dayjs(date, "DD-MM-YYYY", true);
                if (parsed.isValid()) {
                    return parsed.hour(0).minute(0).second(0).millisecond(0).toDate();
                }
                return null;
            };

            // Si no se especifican fechas, usar un rango más amplio (1 año hacia atrás)
            const startDate = min_date ? parseDate(min_date) : dayjs().subtract(1, 'year').hour(0).minute(0).second(0).millisecond(0).toDate();
            const endDate = max_date ? parseDate(max_date) : dayjs().hour(23).minute(59).second(59).millisecond(999).toDate();

            if (max_date && parseDate(max_date)) {
                endDate.setHours(23, 59, 59, 999);
            }

            // Debug: Log query parameters
            console.log('🔍 CustomerPurchaseDetail Debug:', {
                company_id: company_id.toString(),
                customer_id: customer_id.toString(),
                min_date,
                max_date,
                startDate,
                endDate,
                startDateISO: startDate.toISOString(),
                endDateISO: endDate.toISOString()
            });

            // First, let's check if there are any invoices for this customer
            const invoiceCount = await InvoiceModel.countDocuments({
                company: company_id,
                customer: customer_id,
                isArchived: false
            });
            console.log('📊 Total invoices for customer:', invoiceCount);

            // Debug: Check invoices with date filter
            const invoicesWithDateFilter = await InvoiceModel.countDocuments({
                company: company_id,
                customer: customer_id,
                isArchived: false,
                createdAt: {
                    $gte: startDate,
                    $lte: endDate
                }
            });
            console.log('📅 Invoices in date range:', invoicesWithDateFilter);

            // Debug: Get some sample invoices to check dates
            const sampleInvoices = await InvoiceModel.find({
                company: company_id,
                customer: customer_id,
                isArchived: false
            }).limit(3).select('createdAt invoice_type order_number remission_number');
            console.log('📄 Sample invoices:', sampleInvoices);

            // Buscar facturas del cliente y hacer populate de invoice_lines
            const invoices = await InvoiceModel.find({
                company: company_id,
                customer: customer_id,
                isArchived: false,
                createdAt: {
                    $gte: startDate,
                    $lte: endDate
                }
            })
            .populate('invoice_lines')
            .populate('customer', 'name')
            .sort({ createdAt: -1 })
            .lean();

            console.log('📋 Found invoices:', invoices.length);

            // Transformar los datos para obtener la información de productos
            const productData = [];
            
            invoices.forEach(invoice => {
                if (invoice.invoice_lines && invoice.invoice_lines.length > 0) {
                    invoice.invoice_lines.forEach(line => {
                        productData.push({
                            product_name: line.name,
                            product_id: line.item_id,
                            quantity: line.invoiced_quantity,
                            unit_price: line.invoiced_quantity > 0 ? (line.subtotal / line.invoiced_quantity) : 0,
                            total_line: line.total,
                            purchase_date: invoice.createdAt,
                            invoice_number: invoice.invoice_number || invoice.order_number || invoice.remission_number,
                            invoice_type: invoice.invoice_type,
                            seller_name: invoice.created_by?.name || 'N/A',
                            invoice_total: invoice.total
                        });
                    });
                }
            });

            // Debug: Log aggregation results
            console.log('📋 Aggregation results:', {
                productDataLength: productData.length,
                sampleData: productData.slice(0, 2)
            });

            // Calculate summary for this customer
            const uniqueProducts = new Set(productData.map(item => item.product_id));
            const totalQuantity = productData.reduce((sum, item) => sum + (item.quantity || 0), 0);
            const totalAmount = productData.reduce((sum, item) => sum + (item.total_line || 0), 0);
            const uniqueInvoices = new Set(productData.map(item => item.invoice_number));

            const summary = {
                total_products: uniqueProducts.size,
                total_quantity: totalQuantity,
                total_amount: totalAmount,
                total_invoices: uniqueInvoices.size
            };

            return {
                products: productData,
                summary
            };

        } catch (error) {
            throw error
        }
    }
}
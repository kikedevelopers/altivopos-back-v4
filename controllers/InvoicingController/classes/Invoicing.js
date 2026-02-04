const { round } = require('lodash')

module.exports = class Invoicing {
    constructor() { }

    static async invoiceDetails(payload, config) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const VariantRecipeModel = require('../../../database/models/VariantRecipes')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const mongoose = require('mongoose')
        const redis = require('../../../classes/Redis')
        let { invoice_id, company_id } = (payload || {})
        const REDIS_KEY_INVOICE_DATA = `invoice_data_${company_id}:${invoice_id}`

        try {
            const { extend_filters = {}, projection, session } = (config || {})

            invoice_id = Validation.oid(invoice_id, "El identificador de la factura es requerido.")
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")


            const invoice_data = await redis.get(REDIS_KEY_INVOICE_DATA)

            if (invoice_data) {
                return invoice_data
            }

            const invoice = await InvoiceModel.findOne({
                _id: invoice_id,
                company: company_id,
                ...extend_filters
            })
                .populate({
                    path: "company",
                    select: { name: 1 }
                })
                .populate({
                    path: "invoice_lines",
                    select: { item_id: 1, name: 1, cost: 1, total: 1, subtotal: 1, profit: 1, margin: 1, invoiced_quantity: 1, observation: 1, item_totals: 1, pos_config: 1, recipe: 1 }
                })
                .populate({
                    path: "invoice_payments",
                    select: { means_of_payment: 1, payment_channel: 1, amount: 1, payment_received: 1, registered_by: 1, isArchived: 1, createdAt: 1 }
                })
                .populate({
                    path: "customer",
                })
                .populate({
                    path: "table",
                    select: { name: 1 }
                })
                .select(projection || { updatedAt: 0 })
                .session(session)
                .lean()

            if (mongoose.isValidObjectId(invoice?._id) === false) throw new HttpError("No se encontró una factura.", 400)

            if (mongoose.isValidObjectId(invoice?.customer?._id) === false) { // Añadir consumidor final si no tiene cliente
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

    static async branchCreditReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)
        try {
            let { company_id, min_date, max_date, filter_user_id, seller_id, branch_id, status, page = 1, limit = 50, invoice_number } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            if (!filter_user_id && seller_id) filter_user_id = seller_id
            if (filter_user_id) filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            if (branch_id) branch_id = Validation.oid(branch_id, "El identificador de la sucursal no es válido.")

            page = Number(page || 1)
            limit = Number(limit || 50)
            if (!Number.isFinite(page) || page < 1) page = 1
            if (!Number.isFinite(limit) || limit < 1) limit = 50
            if (limit > 200) limit = 200

            // Solo filtrar por fecha si el usuario envía min_date o max_date
            let endDate = null
            let startDate = null

            if (max_date || min_date) {
                const endCandidate = max_date ? dayjs(max_date, "DD-MM-YYYY", true) : dayjs()
                const startCandidate = min_date ? dayjs(min_date, "DD-MM-YYYY", true) : endCandidate.subtract(30, 'day')

                if (max_date && !endCandidate.isValid()) throw new Error('Formato de fecha final inválido. Use DD-MM-YYYY')
                if (min_date && !startCandidate.isValid()) throw new Error('Formato de fecha inicial inválido. Use DD-MM-YYYY')

                endDate = endCandidate.hour(23).minute(59).second(59).millisecond(999).toDate()
                startDate = startCandidate.hour(0).minute(0).second(0).millisecond(0).toDate()
            }

            const todayStart = dayjs().hour(0).minute(0).second(0).millisecond(0).toDate()

            const parsedInvoiceNumber = (invoice_number !== undefined && invoice_number !== null && String(invoice_number).trim() !== '')
                ? Number(String(invoice_number).trim())
                : null

            const query = {
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false,
                branch: { $ne: null },
                ...(branch_id ? { branch: branch_id } : {}),
                ...(startDate && endDate ? { createdAt: { $gte: startDate, $lte: endDate } } : {}),
                ...(filter_user_id ? { $or: [{ created_by: filter_user_id }, { 'created_by._id': filter_user_id }] } : {}),
                ...(Number.isFinite(parsedInvoiceNumber) ? { $or: [{ order_number: parsedInvoiceNumber }, { remission_number: parsedInvoiceNumber }] } : {}),
                ...(status === 'overdue' ? { 'credit_info.expiration_date': { $lt: todayStart } } : {}),
                ...(status === 'current' ? {
                    $or: [
                        { 'credit_info.expiration_date': { $gte: todayStart } },
                        { 'credit_info.expiration_date': { $exists: false } },
                        { 'credit_info.expiration_date': null },
                    ]
                } : {}),
            }

            const total_items = await InvoiceModel.countDocuments(query)
            const invoices = await InvoiceModel.find(query)
                .populate({ path: 'branch', select: 'name' })
                .populate({ path: 'created_by', select: 'name' })
                .populate({ path: 'invoice_payments', match: { isArchived: false }, select: 'amount' })
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean()

            const processedInvoices = invoices.map(invoice => {
                const totalPayments = (invoice.invoice_payments || []).reduce((sum, payment) => sum + (payment.amount || 0), 0)
                const balance = Math.max(0, invoice.total - totalPayments)
                const isOverdue = invoice.credit_info?.expiration_date
                    ? dayjs().isAfter(dayjs(invoice.credit_info.expiration_date), 'day')
                    : false

                return {
                    _id: invoice._id,
                    branch: invoice.branch || null,
                    invoice_number: invoice.order_number || invoice.remission_number,
                    total: invoice.total,
                    payments: totalPayments,
                    balance,
                    seller: invoice.created_by?.name || 'SIN VENDEDOR',
                    due_date: invoice.credit_info?.expiration_date
                        ? dayjs(invoice.credit_info.expiration_date).format('DD-MM-YYYY')
                        : 'SIN FECHA',
                    is_overdue: isOverdue,
                    invoice_date: dayjs(invoice.createdAt).format('DD-MM-YYYY hh:mm A')
                }
            })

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
                pagination: {
                    page,
                    limit,
                    total_items,
                    total_pages: Math.max(1, Math.ceil(total_items / limit)),
                },
                invoices: processedInvoices.map(invoice => ({
                    ...invoice,
                    due_date: invoice.is_overdue ? `${invoice.due_date} VENCIDO` : invoice.due_date,
                    is_overdue: undefined
                }))
            }
        } catch (error) {
            throw error
        }
    }

    static async branchCashReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)
        try {
            let { company_id, min_date, max_date, filter_user_id, seller_id, branch_id, page = 1, limit = 50, invoice_number } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            if (!filter_user_id && seller_id) filter_user_id = seller_id
            if (filter_user_id) filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            if (branch_id) branch_id = Validation.oid(branch_id, "El identificador de la sucursal no es válido.")

            page = Number(page || 1)
            limit = Number(limit || 50)
            if (!Number.isFinite(page) || page < 1) page = 1
            if (!Number.isFinite(limit) || limit < 1) limit = 50
            if (limit > 200) limit = 200

            let endDate = null
            let startDate = null
            if (max_date || min_date) {
                const endCandidate = max_date ? dayjs(max_date, "DD-MM-YYYY", true) : dayjs()
                const startCandidate = min_date ? dayjs(min_date, "DD-MM-YYYY", true) : endCandidate.subtract(30, 'day')
                if (max_date && !endCandidate.isValid()) throw new Error('Formato de fecha final inválido. Use DD-MM-YYYY')
                if (min_date && !startCandidate.isValid()) throw new Error('Formato de fecha inicial inválido. Use DD-MM-YYYY')
                endDate = endCandidate.hour(23).minute(59).second(59).millisecond(999).toDate()
                startDate = startCandidate.hour(0).minute(0).second(0).millisecond(0).toDate()
            }

            const parsedInvoiceNumber = (invoice_number !== undefined && invoice_number !== null && String(invoice_number).trim() !== '')
                ? Number(String(invoice_number).trim())
                : null

            // Nota: aquí "cash" se interpreta como NO crédito (credit_info.is_credit != true)
            const query = {
                company: company_id,
                isArchived: false,
                branch: { $ne: null },
                ...(branch_id ? { branch: branch_id } : {}),
                ...(startDate && endDate ? { createdAt: { $gte: startDate, $lte: endDate } } : {}),
                ...(filter_user_id ? { $or: [{ created_by: filter_user_id }, { 'created_by._id': filter_user_id }] } : {}),
                ...(Number.isFinite(parsedInvoiceNumber) ? { $or: [{ order_number: parsedInvoiceNumber }, { remission_number: parsedInvoiceNumber }] } : {}),
                $or: [
                    { 'credit_info.is_credit': { $ne: true } },
                    { credit_info: { $exists: false } },
                    { credit_info: null },
                ],
            }

            const total_items = await InvoiceModel.countDocuments(query)
            const invoices = await InvoiceModel.find(query)
                .populate({ path: 'branch', select: 'name' })
                .populate({ path: 'created_by', select: 'name' })
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean()

            const processedInvoices = invoices.map(invoice => ({
                _id: invoice._id,
                branch: invoice.branch || null,
                invoice_number: invoice.order_number || invoice.remission_number,
                total: invoice.total,
                seller: invoice.created_by?.name || 'SIN VENDEDOR',
                invoice_date: dayjs(invoice.createdAt).format('DD-MM-YYYY hh:mm A')
            }))

            const totalSales = processedInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0)

            return {
                summary: {
                    total_sales: totalSales,
                    total_invoices: processedInvoices.length,
                },
                pagination: {
                    page,
                    limit,
                    total_items,
                    total_pages: Math.max(1, Math.ceil(total_items / limit)),
                },
                invoices: processedInvoices
            }
        } catch (error) {
            throw error
        }
    }

    static async creditNoteDetails(payload) {
        const CreditNoteModel = require('../../../database/models/CreditNotes')
        const InvoiceLineModel = require('../../../database/models/InvoiceLines')
        const InvoicePaymentModel = require('../../../database/models/InvoicePayments')
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        try {
            let { credit_note_id, company_id } = (payload || {})
            credit_note_id = Validation.oid(credit_note_id, 'El identificador de la nota crédito es requerido.')
            company_id = Validation.oid(company_id, 'El identificador de la empresa es requerido.')

            const creditNote = await CreditNoteModel.findOne({ _id: credit_note_id, company: company_id })
                .populate({ path: 'customer', select: { name: 1, identification_number: 1 } })
                .populate({ path: 'company', select: { name: 1 } })
                .lean()

            if (!creditNote?._id) throw new HttpError('No se encontró la nota de crédito.', 404)

            const [creditNoteLines, originalPayments, originalInvoice] = await Promise.all([
                InvoiceLineModel.find({ invoice_id: creditNote._id })
                    .select({ item_id: 1, name: 1, cost: 1, total: 1, subtotal: 1, profit: 1, margin: 1, invoiced_quantity: 1, observation: 1, item_totals: 1, pos_config: 1, recipe: 1 })
                    .lean(),
                InvoicePaymentModel.find({ invoice_id: creditNote.invoice })
                    .select({ means_of_payment: 1, payment_channel: 1, amount: 1, payment_received: 1, registered_by: 1, isArchived: 1, createdAt: 1 })
                    .lean(),
                InvoiceModel.findOne({ _id: creditNote.invoice, company: company_id })
                    .select({ order_number: 1, remission_number: 1, total: 1, created_by: 1, createdAt: 1 })
                    .lean(),
            ])

            return {
                _id: creditNote._id,
                credit_note_number: creditNote.credit_note_number,
                total: creditNote.total || 0,
                subtotal: creditNote.subtotal || 0,
                observations: creditNote.observations || '',
                discrepancy_response: creditNote.discrepancy_response || null,
                billing_reference: creditNote.billing_reference || null,
                electronic_document: creditNote.electronic_document || null,
                created_by: creditNote.created_by || { name: 'SIN VENDEDOR' },
                customer: creditNote.customer || { name: 'CONSUMIDOR FINAL', identification_number: 222222222222 },
                company: creditNote.company,
                createdAt: creditNote.createdAt,
                invoice: originalInvoice ? { _id: originalInvoice._id, order_number: originalInvoice.order_number, remission_number: originalInvoice.remission_number, total: originalInvoice.total, created_by: originalInvoice.created_by, createdAt: originalInvoice.createdAt } : null,
                credit_note_lines: creditNoteLines,
                invoice_payments: originalPayments,
            }
        } catch (error) {
            throw error
        }
    }

    static async customerTrackingReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const CustomerModel = require('../../../database/models/Customer')
        const CompanyConfig = require('../../../database/models/CompanyConfig')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        try {
            let { company_id, min_date, max_date, customer_id, group_id, business_type_id, customer_type_id, zone_id, city } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            if (customer_id) customer_id = Validation.oid(customer_id, "El identificador del cliente no es válido.")
            if (group_id) group_id = Validation.oid(group_id, "El identificador del grupo no es válido.")
            if (business_type_id) business_type_id = Validation.oid(business_type_id, "El identificador del tipo de negocio no es válido.")
            if (customer_type_id) customer_type_id = Validation.oid(customer_type_id, "El identificador del tipo de cliente no es válido.")
            if (zone_id) zone_id = Validation.oid(zone_id, "El identificador de la zona no es válido.")

            const startDate = min_date ? dayjs(min_date, "DD-MM-YYYY").startOf('day').toDate() : dayjs().subtract(7, 'day').startOf('day').toDate()
            const endDate = max_date ? dayjs(max_date, "DD-MM-YYYY").endOf('day').toDate() : dayjs().endOf('day').toDate()

            const cfg = await CompanyConfig.findOne({ company: company_id }).select({ churn_risk: 1 }).lean()
            const L = Number(cfg?.churn_risk?.low_max_days ?? 14)
            const M = Number(cfg?.churn_risk?.medium_min_days ?? 30)
            const H = Number(cfg?.churn_risk?.high_min_days ?? 45)

            const pipeline = []
            pipeline.push({
                $match: {
                    company: company_id,
                    isArchived: false,
                    ...(customer_id ? { _id: customer_id } : {}),
                    ...(city ? { city } : {}),
                }
            })
            if (group_id) pipeline.push({ $match: { group: group_id } })
            if (business_type_id) pipeline.push({ $match: { business_type: business_type_id } })
            if (customer_type_id) pipeline.push({ $match: { customer_type: customer_type_id } })
            if (zone_id) pipeline.push({ $match: { zone: zone_id } })

            pipeline.push({ $lookup: { from: 'customer_classifications', localField: 'group', foreignField: '_id', as: 'group_doc' } })
            pipeline.push({ $unwind: { path: '$group_doc', preserveNullAndEmptyArrays: true } })
            pipeline.push({ $lookup: { from: 'customer_classifications', localField: 'business_type', foreignField: '_id', as: 'business_type_doc' } })
            pipeline.push({ $unwind: { path: '$business_type_doc', preserveNullAndEmptyArrays: true } })
            pipeline.push({ $lookup: { from: 'customer_classifications', localField: 'customer_type', foreignField: '_id', as: 'customer_type_doc' } })
            pipeline.push({ $unwind: { path: '$customer_type_doc', preserveNullAndEmptyArrays: true } })
            pipeline.push({ $lookup: { from: 'customer_classifications', localField: 'zone', foreignField: '_id', as: 'zone_doc' } })
            pipeline.push({ $unwind: { path: '$zone_doc', preserveNullAndEmptyArrays: true } })

            pipeline.push({
                $lookup: {
                    from: 'invoices',
                    let: { cid: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ['$customer', '$$cid'] },
                                        { $eq: ['$company', company_id] },
                                        { $eq: ['$isArchived', false] },
                                        { $eq: ['$invoice_type', 'remission'] },
                                        { $gte: ['$createdAt', startDate] },
                                        { $lte: ['$createdAt', endDate] },
                                    ]
                                }
                            }
                        },
                        { $project: { _id: 1, total: 1, createdAt: 1 } },
                        { $lookup: { from: 'invoice_lines', localField: '_id', foreignField: 'invoice_id', as: 'lines' } },
                        { $addFields: { invoice_profit: { $sum: '$lines.item_totals.profit' } } },
                    ],
                    as: 'invoices_in_range'
                }
            })

            pipeline.push({
                $lookup: {
                    from: 'invoices',
                    let: { cid: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ['$customer', '$$cid'] },
                                        { $eq: ['$company', company_id] },
                                        { $eq: ['$isArchived', false] },
                                        { $eq: ['$invoice_type', 'remission'] },
                                    ]
                                }
                            }
                        },
                        { $sort: { createdAt: -1 } },
                        { $limit: 1 },
                        { $project: { createdAt: 1 } }
                    ],
                    as: 'last_invoice'
                }
            })

            // Lookup rápido: últimas N compras por cliente para calcular periodicidad
            const PERIODICITY_LIMIT = 10
            pipeline.push({
                $lookup: {
                    from: 'invoices',
                    let: { cid: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ['$customer', '$$cid'] },
                                        { $eq: ['$company', company_id] },
                                        { $eq: ['$isArchived', false] },
                                        { $eq: ['$invoice_type', 'remission'] },
                                    ]
                                }
                            }
                        },
                        { $sort: { createdAt: -1 } },
                        { $limit: PERIODICITY_LIMIT },
                        { $project: { _id: 0, createdAt: 1 } }
                    ],
                    as: 'last_invoices_for_periodicity'
                }
            })

            pipeline.push({
                $addFields: {
                    frequency: { $size: '$invoices_in_range' },
                    total_amount: { $sum: '$invoices_in_range.total' },
                    total_profit: { $sum: '$invoices_in_range.invoice_profit' },
                    dates: { $map: { input: '$invoices_in_range', as: 'inv', in: '$$inv.createdAt' } },
                    last_dates: { $map: { input: '$last_invoices_for_periodicity', as: 'inv', in: '$$inv.createdAt' } },
                    group_name: '$group_doc.name',
                    business_type_name: '$business_type_doc.name',
                    customer_type_name: '$customer_type_doc.name',
                    zone_name: '$zone_doc.name',
                    last_purchase_date: { $ifNull: [{ $arrayElemAt: ['$last_invoice.createdAt', 0] }, null] },
                    days_since_last: {
                        $cond: [
                            { $gt: [{ $size: '$last_invoice' }, 0] },
                            { $round: [{ $divide: [{ $subtract: [{ $literal: endDate }, { $arrayElemAt: ['$last_invoice.createdAt', 0] }] }, 1000 * 60 * 60 * 24] }, 2] },
                            null
                        ]
                    }
                }
            })

            pipeline.push({
                $project: {
                    _id: 1, name: 1, city: 1,
                    group: 1, business_type: 1, customer_type: 1, zone: 1,
                    group_name: 1, business_type_name: 1, customer_type_name: 1, zone_name: 1,
                    frequency: 1, total_amount: 1, total_profit: 1, dates: 1, last_dates: 1, last_purchase_date: 1, days_since_last: 1,
                    purchase_period_days: 1, high_grace_days: 1
                }
            })

            pipeline.push({ $sort: { total_amount: -1 } })

            const rows = await CustomerModel.aggregate(pipeline)

            const result = rows.map(r => {
                const total = r.total_amount || 0
                const profit = r.total_profit || 0
                const margin = total > 0 ? round((profit / total) * 100, 2) : 0
                // Para periodicidad usar últimas N compras (quick option). Si no hay, caer a fechas en rango.
                const baseDates = (r.last_dates && r.last_dates.length > 0) ? r.last_dates : (r.dates || [])
                const dates = [...baseDates].sort((a, b) => new Date(a) - new Date(b))
                let periodicity = null
                if (dates.length > 1) {
                    let diffsDays = 0
                    for (let i = 1; i < dates.length; i++) {
                        const prev = dayjs(dates[i - 1])
                        const curr = dayjs(dates[i])
                        diffsDays += (curr.diff(prev, 'hour', true) / 24)
                    }
                    periodicity = round(diffsDays / (dates.length - 1), 2)
                }
                const days_since_last = r.days_since_last != null ? Number(r.days_since_last) : null
                let risk_label = 'bajo'
                if (days_since_last == null) {
                    risk_label = 'bajo'
                } else {
                    const period = (r?.purchase_period_days != null) ? Number(r.purchase_period_days) : null
                    const graceHigh = Number(r?.high_grace_days || 0)
                    if (period != null) {
                        const medium_min = period
                        const high_min = period + graceHigh
                        if (days_since_last >= high_min) {
                            risk_label = 'alto'
                        } else if (days_since_last >= medium_min) {
                            risk_label = 'medio'
                        } else {
                            risk_label = 'bajo'
                        }
                    } else {
                        if (days_since_last >= H) {
                            risk_label = 'alto'
                        } else if (days_since_last >= M) {
                            risk_label = 'medio'
                        } else if (days_since_last < L) {
                            risk_label = 'bajo'
                        } else {
                            risk_label = 'bajo'
                        }
                    }
                }
                const risk_score = days_since_last
                return { _id: r._id, name: r.name, city: r.city || '', group: r.group || null, business_type: r.business_type || null, customer_type: r.customer_type || null, zone: r.zone || null, group_name: r.group_name || null, business_type_name: r.business_type_name || null, customer_type_name: r.customer_type_name || null, zone_name: r.zone_name || null, frequency: r.frequency || 0, total_amount: total, total_profit: profit, margin, periodicity, last_purchase_date: r.last_purchase_date || null, days_since_last, purchase_period_days: r.purchase_period_days ?? null, high_grace_days: r.high_grace_days ?? 0, risk_score, risk_label }
            })

            const summary = {
                total_customers: result.length,
                total_invoices: result.reduce((acc, c) => acc + (c.frequency || 0), 0),
                total_amount: result.reduce((acc, c) => acc + (c.total_amount || 0), 0),
                total_profit: result.reduce((acc, c) => acc + (c.total_profit || 0), 0),
                margin: (() => { const ta = result.reduce((a, c) => a + (c.total_amount || 0), 0); const tp = result.reduce((a, c) => a + (c.total_profit || 0), 0); return ta > 0 ? round((tp / ta) * 100, 2) : 0 })()
            }

            return { customers: result, summary }
        } catch (error) { throw error }
    }

    static async customerTrackingProducts(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        try {
            let { company_id, customer_id, min_date, max_date } = (payload || {})
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            customer_id = Validation.oid(customer_id, "El identificador del cliente es requerido.")

            const startDate = min_date ? dayjs(min_date, "DD-MM-YYYY").startOf('day').toDate() : dayjs().subtract(7, 'day').startOf('day').toDate()
            const endDate = max_date ? dayjs(max_date, "DD-MM-YYYY").endOf('day').toDate() : dayjs().endOf('day').toDate()

            // Traer facturas con populate de invoice_lines (como en historial) y consolidar líneas en JS
            const invoices = await InvoiceModel.find({
                company: company_id,
                customer: customer_id,
                isArchived: false,
                invoice_type: 'remission',
                createdAt: { $gte: startDate, $lte: endDate }
            })
                .populate({ path: 'invoice_lines' })
                .select({ invoice_lines: 1 })
                .lean()

            const productsMap = new Map()
            for (const inv of (invoices || [])) {
                for (const line of (inv.invoice_lines || [])) {
                    if (line?.isArchived) continue
                    const key = String(line.item_id)
                    const curr = productsMap.get(key) || { _id: line.item_id, name: line.name, total_qty: 0, total_amount: 0, total_profit: 0 }
                    curr.total_qty += (line.invoiced_quantity || 0)
                    curr.total_amount += (line?.item_totals?.total || 0)
                    curr.total_profit += (line?.item_totals?.profit || 0)
                    productsMap.set(key, curr)
                }
            }

            const products = Array.from(productsMap.values())
                .map(p => ({ ...p, margin: (p.total_amount > 0) ? round((p.total_profit / p.total_amount) * 100, 2) : 0 }))
                .sort((a, b) => (b.total_amount - a.total_amount))

            const summary = {
                total_products: products.length,
                total_qty: products.reduce((acc, p) => acc + (p.total_qty || 0), 0),
                total_amount: products.reduce((acc, p) => acc + (p.total_amount || 0), 0),
                total_profit: products.reduce((acc, p) => acc + (p.total_profit || 0), 0),
                margin: (() => { const ta = products.reduce((a, p) => a + (p.total_amount || 0), 0); const tp = products.reduce((a, p) => a + (p.total_profit || 0), 0); return ta > 0 ? round((tp / ta) * 100, 2) : 0 })()
            }
            return { products, summary }
        } catch (error) { throw error }
    }

    static async customerTrackingHistory(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        try {
            let { company_id, customer_id, min_date, max_date } = (payload || {})
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            customer_id = Validation.oid(customer_id, "El identificador del cliente es requerido.")
            const startDate = min_date ? dayjs(min_date, "DD-MM-YYYY").startOf('day').toDate() : dayjs().subtract(7, 'day').startOf('day').toDate()
            const endDate = max_date ? dayjs(max_date, "DD-MM-YYYY").endOf('day').toDate() : dayjs().endOf('day').toDate()

            const invoices = await InvoiceModel.find({ company: company_id, customer: customer_id, isArchived: false, invoice_type: 'remission', createdAt: { $gte: startDate, $lte: endDate } })
                .populate('invoice_lines')
                .populate('customer', 'name city')
                .sort({ createdAt: -1 })
                .lean()

            const results = invoices.map(inv => {
                const profit = (inv.invoice_lines || []).reduce((acc, l) => acc + (l?.item_totals?.profit || 0), 0)
                const margin = inv.total > 0 ? round((profit / inv.total) * 100, 2) : 0
                return { ...inv, invoice_profit: profit, invoice_margin: margin }
            })

            return { invoices: results }
        } catch (error) { throw error }
    }

    static async groupReport(payload) {
        // ... rest of the code remains the same ...

    }

    static async salesReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const DeliveryShippingModel = require('../../../database/models/DeliveryShipping')
        const Validation = require('../../../classes/Validation')
        const HttpError = require('../../../classes/HttpError')
        const dayjs = require('dayjs')
        const _ = require('lodash')

        try {
            let { 
                company_id, 
                invoice_type, 
                min_date, 
                max_date, 
                group_by, 
                filter_user_id,
                customer_ids,
                invoice_number,
                business_type,
                zone,
                city,
                neighborhood
            } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            // Validar opcionalmente el vendedor/creador si se envía
            if (filter_user_id) {
                filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            }

            const query_invoice_type = (invoice_type !== undefined) ?
                ["order", "remission", "quote"].some((type) => type === invoice_type) ? { invoice_type } : (() => { throw new HttpError(`invoice_type: ${invoice_type} no valido.`) })()
                :
                { invoice_type: { $in: ["order", "remission", "quote"] } }

            // Buscar facturas que cumplan con el rango de fechas
            // Créditos: por createdAt de factura
            // Efectivo: por createdAt de pagos (InvoicePayments)
            const dateRangeStart = dayjs(min_date, "DD-MM-YYYY").startOf("day").toDate()
            const dateRangeEnd = dayjs(max_date, "DD-MM-YYYY").endOf("day").toDate()
            
            // Obtener IDs de facturas con pagos en el rango de fechas (para ventas en efectivo)
            const InvoicePaymentModel = require('../../../database/models/InvoicePayments')
            const paymentsInRange = await InvoicePaymentModel.find({
                company: company_id,
                isArchived: false,
                createdAt: {
                    $gte: dateRangeStart,
                    $lte: dateRangeEnd,
                }
            }).select({ invoice_id: 1, createdAt: 1 }).lean()

            const paidInvoiceIds = paymentsInRange.map(p => p.invoice_id)
            
            // Crear mapa de invoice_id -> fecha de primer pago en el rango
            const paymentDateMap = {}
            paymentsInRange.forEach(payment => {
                const invoiceId = String(payment.invoice_id)
                if (!paymentDateMap[invoiceId] || new Date(payment.createdAt) < new Date(paymentDateMap[invoiceId])) {
                    paymentDateMap[invoiceId] = payment.createdAt
                }
            })
            
            // Construir query de rango de fechas
            // Para pedidos y cotizaciones: usar createdAt simple
            // Para remisiones: usar lógica compleja de crédito/efectivo
            let query_date_range
            
            if (invoice_type === 'order' || invoice_type === 'quote') {
                // Pedidos y cotizaciones: filtrar solo por createdAt
                query_date_range = {
                    createdAt: {
                        $gte: dateRangeStart,
                        $lte: dateRangeEnd,
                    }
                }
            } else {
                // Remisiones: lógica compleja de crédito/efectivo
                query_date_range = {
                    $or: [
                        {
                            // Ventas a crédito: usar createdAt de la factura
                            'credit_info.is_credit': true,
                            createdAt: {
                                $gte: dateRangeStart,
                                $lte: dateRangeEnd,
                            }
                        },
                        // Solo agregar condición de efectivo si hay pagos en el rango
                        ...(paidInvoiceIds.length > 0 ? [{
                            // Ventas en efectivo: usar IDs de facturas con pagos en el rango
                            $or: [
                                { 'credit_info.is_credit': false },
                                { 'credit_info.is_credit': { $exists: false } }
                            ],
                            _id: { $in: paidInvoiceIds }
                        }] : [])
                    ]
                }
            }
            
            // Filtro por número de factura
            const invoiceNumberFilter = {}
            if (invoice_number) {
                const parsedNumber = parseInt(invoice_number, 10)
                if (!isNaN(parsedNumber)) {
                    invoiceNumberFilter.$or = [
                        { order_number: parsedNumber },
                        { remission_number: parsedNumber }
                    ]
                }
            }

            // Construir query base
            const baseQuery = {
                company: company_id,
                ...query_invoice_type,
                isArchived: false,
                ...invoiceNumberFilter
            }
            
            // Usar $and para combinar múltiples condiciones $or sin que se sobrescriban
            const andConditions = [query_date_range]
            
            if (filter_user_id) {
                andConditions.push({
                    $or: [{ created_by: filter_user_id }, { 'created_by._id': filter_user_id }]
                })
            }
            
            const query = {
                ...baseQuery,
                $and: andConditions,
            }

            let invoices = await InvoiceModel.find(query)
                .select({ created_by: 1, customer: 1, order_number: 1, remission_number: 1, invoice_lines: 1, balance: 1, electronic_document: 1, createdAt: 1, updatedAt: 1, credit_info: 1 })
                .populate({
                    path: "invoice_lines",
                    select: { item_totals: 1 }
                })
                .populate({
                    path: "customer",
                    select: { 
                        name: 1, 
                        _id: 1,
                        business_type: 1,
                        zone: 1,
                        city: 1,
                        municipality: 1
                    },
                    populate: [
                        { path: 'business_type', select: 'name' },
                        { path: 'zone', select: 'name' },
                        { path: 'municipality', select: 'name' }
                    ]
                })
                .populate({
                    path: "invoice_payments",
                    select: { _id: 1, means_of_payment: 1, registered_by: 1 }
                })
                .lean()

            // Aplicar filtros post-query para campos de customer
            if (customer_ids) {
                const decodedCustomerIds = decodeURIComponent(customer_ids)
                const customerIdArray = decodedCustomerIds.split(',').map(id => id.trim()).filter(id => id)
                if (customerIdArray.length > 0) {
                    invoices = invoices.filter(inv => 
                        inv.customer && customerIdArray.includes(String(inv.customer._id))
                    )
                }
            }

            if (business_type) {
                invoices = invoices.filter(inv => {
                    const customerBusinessType = inv.customer?.business_type?.name || ''
                    return customerBusinessType.toLowerCase().includes(business_type.toLowerCase())
                })
            }

            if (zone) {
                invoices = invoices.filter(inv => {
                    const customerZone = inv.customer?.zone?.name || ''
                    return customerZone.toLowerCase().includes(zone.toLowerCase())
                })
            }

            if (city) {
                invoices = invoices.filter(inv => {
                    const customerCity = inv.customer?.city || ''
                    return customerCity.toLowerCase().includes(city.toLowerCase())
                })
            }

            if (neighborhood) {
                invoices = invoices.filter(inv => {
                    const customerNeighborhood = inv.customer?.municipality?.name || ''
                    return customerNeighborhood.toLowerCase().includes(neighborhood.toLowerCase())
                })
            }
            
            // Agregar fecha de pago a cada factura
            invoices = invoices.map(invoice => {
                const invoiceId = String(invoice._id)
                const paymentDate = paymentDateMap[invoiceId]
                return {
                    ...invoice,
                    payment_date: paymentDate || null
                }
            })
            
            // Ordenar por la fecha correspondiente según el tipo de venta
            invoices = invoices.sort((a, b) => {
                const dateA = a?.credit_info?.is_credit ? new Date(a.createdAt) : new Date(a.payment_date || a.updatedAt)
                const dateB = b?.credit_info?.is_credit ? new Date(b.createdAt) : new Date(b.payment_date || b.updatedAt)
                return dateB - dateA // Orden descendente (más reciente primero)
            })

            let shippingByInvoiceId = {}
            if (group_by !== 'date') {
                const invoiceIds = (invoices || []).map((i) => i?._id).filter(Boolean)
                if (invoiceIds.length > 0) {
                    const shippings = await DeliveryShippingModel
                        .find({ company: company_id, invoice: { $in: invoiceIds }, isArchived: false })
                        .select({ invoice: 1, delivery: 1, payer_mode: 1, amount: 1, balance: 1 })
                        .populate([{ path: 'delivery', select: { name: 1 } }])
                        .lean()

                    shippingByInvoiceId = (shippings || []).reduce((acc, row) => {
                        acc[String(row.invoice)] = row
                        return acc
                    }, {})
                }
            }

            if (group_by === "date") {
                // Solo agrupar por fecha en el backend
                invoices = _.groupBy(invoices, (invoice) => {
                    // Usar createdAt para créditos, payment_date para efectivo
                    const dateToUse = invoice?.credit_info?.is_credit ? invoice.createdAt : (invoice.payment_date || invoice.updatedAt)
                    return dayjs(dateToUse).format("MM-DD-YYYY")
                })
                let new_array = []
                Object.keys(invoices).forEach((key, index) => {
                    invoices[key] = Invoicing.detailReport(invoices[key])
                    delete invoices[key].results
                    new_array.push({ ...invoices[key], date: key, _id: (index + 1) })
                })
                invoices = new_array
            } else {
                // Para seller, cashier, customer, payment_method, o none: devolver datos sin agrupar
                // El frontend manejará la agrupación con UI colapsable
                invoices = invoices.map((item) => {
                    const invoice_lines = (item?.invoice_lines || [])
                    delete item.invoice_lines

                    item.total = invoice_lines.reduce((acc, line) => (acc + (line?.item_totals?.total || 0)), 0)
                    item.profit = invoice_lines.reduce((acc, line) => (acc + (line?.item_totals?.profit || 0)), 0)
                    item.margin = round(((item.profit / item.total) * 100), 2)

                    item.customer = Boolean((item?.customer?._id)) ? item.customer : { name: "CONSUMIDOR FINAL" }

                    item.delivery_shipping = shippingByInvoiceId[String(item?._id)] || null

                    return item
                })
            }

            return invoices
        } catch (error) {
            throw error
        }
    }

    static async creditNoteReport(payload) {
        const CreditNoteModel = require('../../../database/models/CreditNotes')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')

        try {
            let { company_id, min_date, max_date, filter_user_id } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            if (filter_user_id) {
                filter_user_id = Validation.oid(filter_user_id, "El identificador del usuario no es válido.")
            }

            const query_date_range = {
                createdAt: {
                    $gte: dayjs(min_date, "DD-MM-YYYY").startOf("day").toDate(),
                    $lte: dayjs(max_date, "DD-MM-YYYY").endOf("day").toDate(),
                }
            }

            const query = {
                company: company_id,
                isArchived: false,
                ...query_date_range,
                ...(filter_user_id ? { 'created_by._id': filter_user_id } : {}),
            }

            const creditNotes = await CreditNoteModel.find(query)
                .select({
                    created_by: 1,
                    customer: 1,
                    credit_note_number: 1,
                    total: 1,
                    billing_reference: 1,
                    discrepancy_response: 1,
                    observations: 1,
                    createdAt: 1,
                    updatedAt: 1,
                })
                .populate({
                    path: "customer",
                    select: { name: 1, _id: 1 }
                })
                .sort({ createdAt: -1 })
                .lean()

            const processedCreditNotes = creditNotes.map((item) => {
                item.customer = Boolean((item?.customer?._id)) ? item.customer : { name: "CONSUMIDOR FINAL" }
                // Renombrar para compatibilidad con frontend
                item.order_number = item.credit_note_number
                return item
            })

            return processedCreditNotes
        } catch (error) {
            throw error
        }
    }

    static detailReport(invoices = []) {
        return invoices.reduce((acc, item) => {
            const invoice_lines = (item?.invoice_lines || [])
            delete item.invoice_lines

            acc.length += 1
            acc.total += invoice_lines.reduce((acc, line) => (acc + (line?.item_totals?.total || 0)), 0)
            acc.profit += invoice_lines.reduce((acc, line) => (acc + (line?.item_totals?.profit || 0)), 0)
            acc.margin = round(((acc.profit / acc.total) * 100), 2)

            item.customer = Boolean((item?.customer?._id)) ? item.customer : { name: "CONSUMIDOR FINAL" }

            acc.results.push(item)

            return acc
        }, { length: 0, total: 0, profit: 0, margin: 0, results: [] })
    }

    static async creditReport(payload) {
        const InvoiceModel = require('../../../database/models/Invoices')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)
        try {
            let { company_id, min_date, max_date, filter_user_id, seller_id, customer_id, customer_ids, status, page = 1, limit = 50, invoice_number, search_term } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            // compatibilidad: frontend envía seller_id; backend histórico usa filter_user_id
            if (!filter_user_id && seller_id) filter_user_id = seller_id
            
            // Determinar si filter_user_id es un ObjectId o un nombre de vendedor
            let sellerFilter = null
            const mongoose = require('mongoose')
            if (filter_user_id) {
                const trimmedValue = String(filter_user_id).trim()
                if (mongoose.Types.ObjectId.isValid(trimmedValue) && trimmedValue.length === 24) {
                    // Es un ObjectId válido
                    sellerFilter = { type: 'id', value: trimmedValue }
                } else {
                    // Es un nombre de vendedor
                    sellerFilter = { type: 'name', value: trimmedValue }
                }
            }
            
            // Procesar customer_ids (múltiples clientes)
            let customerIdArray = []
            if (customer_ids) {
                const decodedCustomerIds = decodeURIComponent(customer_ids)
                customerIdArray = decodedCustomerIds.split(',')
                    .map(id => id.trim())
                    .filter(id => id && mongoose.Types.ObjectId.isValid(id))
                    .map(id => new mongoose.Types.ObjectId(id))
            }
            
            // Compatibilidad con customer_id (un solo cliente)
            if (customer_id) {
                customer_id = Validation.oid(customer_id, "El identificador del cliente no es válido.")
            }

            page = Number(page || 1)
            limit = Number(limit || 50)
            if (!Number.isFinite(page) || page < 1) page = 1
            if (!Number.isFinite(limit) || limit < 1) limit = 50
            if (limit > 200) limit = 200

            // Solo filtrar por fecha si el usuario envía min_date o max_date
            let endDate = null
            let startDate = null

            if (max_date || min_date) {
                const endCandidate = max_date ? dayjs(max_date, "DD-MM-YYYY", true) : dayjs()
                const startCandidate = min_date ? dayjs(min_date, "DD-MM-YYYY", true) : endCandidate.subtract(30, 'day')

                if (max_date && !endCandidate.isValid()) throw new Error('Formato de fecha final inválido. Use DD-MM-YYYY')
                if (min_date && !startCandidate.isValid()) throw new Error('Formato de fecha inicial inválido. Use DD-MM-YYYY')

                endDate = endCandidate.hour(23).minute(59).second(59).millisecond(999).toDate()
                startDate = startCandidate.hour(0).minute(0).second(0).millisecond(0).toDate()
            }

            const todayStart = dayjs().hour(0).minute(0).second(0).millisecond(0).toDate()

            const parsedInvoiceNumber = (invoice_number !== undefined && invoice_number !== null && String(invoice_number).trim() !== '')
                ? Number(String(invoice_number).trim())
                : null

            // base query
            const query = {
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false,
                branch: null,
                ...(startDate && endDate ? { updatedAt: { $gte: startDate, $lte: endDate } } : {}),
                // Solo aplicar filtro de vendedor por ID si es un ObjectId válido
                ...(sellerFilter?.type === 'id' ? { $or: [{ created_by: sellerFilter.value }, { 'created_by._id': sellerFilter.value }] } : {}),
                // Filtro de clientes: priorizar customer_ids (múltiples), luego customer_id (uno solo)
                ...(customerIdArray.length > 0 ? { customer: { $in: customerIdArray } } : customer_id ? { customer: customer_id } : {}),
                ...(Number.isFinite(parsedInvoiceNumber) ? { $or: [{ order_number: parsedInvoiceNumber }, { remission_number: parsedInvoiceNumber }] } : {}),
                // Filtro por estado de pago
                ...(status === 'pending' ? { balance: { $gt: 0 } } : {}), // Créditos pendientes (con saldo > 0)
                ...(status === 'paid' ? { balance: 0 } : {}), // Créditos pagados (saldo exactamente 0)
                ...(status === 'overdue' ? { 'credit_info.expiration_date': { $lt: todayStart }, balance: { $gt: 0 } } : {}),
                ...(status === 'current' ? {
                    balance: { $gt: 0 },
                    $or: [
                        { 'credit_info.expiration_date': { $gte: todayStart } },
                        { 'credit_info.expiration_date': { $exists: false } },
                        { 'credit_info.expiration_date': null },
                    ]
                } : {}),
            }

            // Determinar si necesitamos cargar todos los registros para filtrar por búsqueda
            const hasSearchTerm = search_term && String(search_term).trim() !== ''
            const hasSellerNameFilter = sellerFilter?.type === 'name'
            const needsPostProcessingFilter = hasSearchTerm || hasSellerNameFilter

            // Contar el total de documentos y calcular summary cuando no hay post-procesamiento
            let total_items_count = 0
            let summaryStats = null
            
            if (!needsPostProcessingFilter) {
                // Usar aggregation para obtener count y summary en una sola query
                const aggregationResult = await InvoiceModel.aggregate([
                    { $match: query },
                    {
                        $lookup: {
                            from: 'invoice_payments',
                            localField: '_id',
                            foreignField: 'invoice_id',
                            as: 'invoice_payments'
                        }
                    },
                    {
                        $addFields: {
                            totalPayments: {
                                $sum: {
                                    $map: {
                                        input: {
                                            $filter: {
                                                input: '$invoice_payments',
                                                cond: { $eq: ['$$this.isArchived', false] }
                                            }
                                        },
                                        in: '$$this.amount'
                                    }
                                }
                            },
                            balance: {
                                $max: [
                                    0,
                                    {
                                        $subtract: [
                                            '$total',
                                            {
                                                $sum: {
                                                    $map: {
                                                        input: {
                                                            $filter: {
                                                                input: '$invoice_payments',
                                                                cond: { $eq: ['$$this.isArchived', false] }
                                                            }
                                                        },
                                                        in: '$$this.amount'
                                                    }
                                                }
                                            }
                                        ]
                                    }
                                ]
                            },
                            is_overdue: {
                                $cond: {
                                    if: { $ifNull: ['$credit_info.expiration_date', false] },
                                    then: { $lt: ['$credit_info.expiration_date', todayStart] },
                                    else: false
                                }
                            }
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            total_items: { $sum: 1 },
                            total_credit: { $sum: '$total' },
                            total_payments: { $sum: '$totalPayments' },
                            total_pending: { $sum: '$balance' },
                            overdue_invoices: {
                                $sum: {
                                    $cond: [{ $eq: ['$is_overdue', true] }, 1, 0]
                                }
                            }
                        }
                    }
                ])

                if (aggregationResult.length > 0) {
                    const stats = aggregationResult[0]
                    total_items_count = stats.total_items
                    summaryStats = {
                        total_credit: stats.total_credit,
                        total_payments: stats.total_payments,
                        total_pending: stats.total_pending,
                        total_invoices: stats.total_items,
                        overdue_invoices: stats.overdue_invoices,
                        current_invoices: stats.total_items - stats.overdue_invoices
                    }
                }
            }

            // Si hay filtros que requieren post-procesamiento, cargar todos los registros
            // De lo contrario, aplicar paginación directamente
            const queryBuilder = InvoiceModel.find(query)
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
                .sort({ updatedAt: -1 })

            // Solo aplicar paginación si NO hay filtros de post-procesamiento
            if (!needsPostProcessingFilter) {
                queryBuilder.skip((page - 1) * limit).limit(limit)
            }

            const creditInvoices = await queryBuilder.lean()

            // Process each invoice to calculate payments and status
            let processedInvoices = creditInvoices.map(invoice => {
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
                    invoice_date: dayjs(invoice.createdAt).format('DD-MM-YYYY hh:mm A'),
                    createdAt: invoice.createdAt,
                    updatedAt: invoice.updatedAt,
                }
            })

            // Filtrar por nombre de vendedor si se especificó
            if (hasSellerNameFilter) {
                const searchName = sellerFilter.value.toLowerCase()
                processedInvoices = processedInvoices.filter(invoice => {
                    const sellerName = (invoice.seller || '').toLowerCase()
                    return sellerName.includes(searchName)
                })
            }

            // Filtrar por término de búsqueda general (cliente, factura, vendedor)
            if (hasSearchTerm) {
                const searchLower = String(search_term).trim().toLowerCase()
                processedInvoices = processedInvoices.filter(invoice => {
                    const customerName = (invoice.customer?.name || '').toLowerCase()
                    const invoiceNumber = String(invoice.invoice_number || '').toLowerCase()
                    const sellerName = (invoice.seller || '').toLowerCase()
                    
                    return customerName.includes(searchLower) || 
                           invoiceNumber.includes(searchLower) || 
                           sellerName.includes(searchLower)
                })
            }

            // Calcular total_items después de filtrar
            const total_items = needsPostProcessingFilter ? processedInvoices.length : total_items_count

            // Calculate summary statistics
            let summary
            if (needsPostProcessingFilter) {
                // Calcular ANTES de paginar (sobre todos los registros filtrados)
                const totalCredit = processedInvoices.reduce((sum, inv) => sum + inv.total, 0)
                const totalPayments = processedInvoices.reduce((sum, inv) => sum + inv.payments, 0)
                const totalPending = processedInvoices.reduce((sum, inv) => sum + inv.balance, 0)
                const overdueCount = processedInvoices.filter(inv => inv.is_overdue).length
                const currentCount = processedInvoices.length - overdueCount
                
                summary = {
                    total_credit: totalCredit,
                    total_payments: totalPayments,
                    total_pending: totalPending,
                    total_invoices: processedInvoices.length,
                    overdue_invoices: overdueCount,
                    current_invoices: currentCount
                }
            } else {
                // Usar el summary calculado por aggregation
                summary = summaryStats || {
                    total_credit: 0,
                    total_payments: 0,
                    total_pending: 0,
                    total_invoices: 0,
                    overdue_invoices: 0,
                    current_invoices: 0
                }
            }

            // Aplicar paginación si hubo filtros de post-procesamiento
            if (needsPostProcessingFilter) {
                const startIndex = (page - 1) * limit
                const endIndex = startIndex + limit
                processedInvoices = processedInvoices.slice(startIndex, endIndex)
            }

            return {
                summary,
                pagination: {
                    page,
                    limit,
                    total_items,
                    total_pages: Math.max(1, Math.ceil(total_items / limit)),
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

    static async customerCreditSummary(payload) {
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
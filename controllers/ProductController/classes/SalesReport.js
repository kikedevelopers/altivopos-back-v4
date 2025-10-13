module.exports = class SalesReport {
    constructor() {
        this.InvoiceLine = require('../../../database/models/InvoiceLines')
        this.Invoice = require('../../../database/models/Invoices')
        this.HttpError = require('../../../classes/HttpError')
        this.mongoose = require('mongoose')
    }

    /**
     * Obtiene un resumen agrupado de productos vendidos por fecha
     * @param {Object} params - Parámetros de búsqueda
     * @param {String} params.company_id - ID de la compañía
     * @param {Date} params.start_date - Fecha de inicio
     * @param {Date} params.end_date - Fecha de fin
     * @returns {Array} Lista de productos agrupados con totales
     */
    async getSalesSummary({ company_id, start_date, end_date }) {
        try {
            if (!this.mongoose.isValidObjectId(company_id)) {
                throw new this.HttpError('ID de compañía inválido', 400, 'INVALID_COMPANY_ID')
            }

            const startDate = start_date ? new Date(start_date) : new Date(new Date().setHours(0, 0, 0, 0))
            const endDate = end_date ? new Date(end_date) : new Date(new Date().setHours(23, 59, 59, 999))

            // Obtener todas las facturas en el rango de fechas
            const invoices = await this.Invoice.find({
                company: company_id,
                isArchived: false,
                invoice_type: 'remission', // Solo facturas cerradas
                createdAt: {
                    $gte: startDate,
                    $lte: endDate
                }
            }).select('_id order_number remission_number customer createdAt').lean()

            const invoiceIds = invoices.map(inv => inv._id)

            // Agregar las líneas de factura por producto
            const salesSummary = await this.InvoiceLine.aggregate([
                {
                    $match: {
                        invoice_id: { $in: invoiceIds },
                        company: new this.mongoose.Types.ObjectId(company_id)
                    }
                },
                {
                    $group: {
                        _id: '$item_id',
                        product_name: { $first: '$name' },
                        total_quantity: { $sum: '$invoiced_quantity' },
                        total_cost: { $sum: '$item_totals.cost' },
                        total_sales: { $sum: '$item_totals.total' },
                        total_profit: { $sum: '$item_totals.profit' },
                        invoice_count: { $sum: 1 }
                    }
                },
                {
                    $project: {
                        _id: 1,
                        product_name: 1,
                        total_quantity: 1,
                        total_cost: { $round: ['$total_cost', 2] },
                        total_sales: { $round: ['$total_sales', 2] },
                        total_profit: { $round: ['$total_profit', 2] },
                        invoice_count: 1
                    }
                },
                {
                    $sort: { total_quantity: -1 }
                }
            ])

            return salesSummary
        } catch (error) {
            throw error
        }
    }

    /**
     * Obtiene el detalle de ventas de un producto específico
     * @param {Object} params - Parámetros de búsqueda
     * @param {String} params.company_id - ID de la compañía
     * @param {String} params.product_id - ID del producto
     * @param {Date} params.start_date - Fecha de inicio
     * @param {Date} params.end_date - Fecha de fin
     * @returns {Array} Lista detallada de ventas del producto
     */
    async getProductSalesDetail({ company_id, product_id, start_date, end_date }) {
        try {
            if (!this.mongoose.isValidObjectId(company_id)) {
                throw new this.HttpError('ID de compañía inválido', 400, 'INVALID_COMPANY_ID')
            }

            if (!this.mongoose.isValidObjectId(product_id)) {
                throw new this.HttpError('ID de producto inválido', 400, 'INVALID_PRODUCT_ID')
            }

            const startDate = start_date ? new Date(start_date) : new Date(new Date().setHours(0, 0, 0, 0))
            const endDate = end_date ? new Date(end_date) : new Date(new Date().setHours(23, 59, 59, 999))

            // Obtener las líneas de factura del producto
            const salesDetail = await this.InvoiceLine.find({
                company: company_id,
                item_id: product_id,
                createdAt: {
                    $gte: startDate,
                    $lte: endDate
                }
            })
                .populate({
                    path: 'invoice_id',
                    select: 'order_number remission_number invoice_type customer createdAt',
                    match: { isArchived: false, invoice_type: 'remission' },
                    populate: {
                        path: 'customer',
                        select: 'name'
                    }
                })
                .select('name invoiced_quantity cost total item_totals.cost item_totals.total item_totals.profit createdAt')
                .sort({ createdAt: -1 })
                .lean()

            // Filtrar solo las líneas que tienen factura válida
            const validSales = salesDetail
                .filter(line => line.invoice_id !== null)
                .map(line => ({
                    _id: line._id,
                    date: line.createdAt,
                    type: line.invoice_id.invoice_type,
                    origin: line.invoice_id.invoice_type === 'remission' ? 'Remisión' : 'Orden',
                    quantity: line.invoiced_quantity,
                    document: line.invoice_id.remission_number || line.invoice_id.order_number,
                    cost: line.item_totals.cost,
                    sale_price: line.item_totals.total,
                    profit: line.item_totals.profit,
                    customer_name: line.invoice_id.customer?.name || 'Cliente general'
                }))

            return validSales
        } catch (error) {
            throw error
        }
    }
}

const Purchase = require('../../../database/models/Purchases')
const PurchaseLine = require('../../../database/models/PurchaseLine')
const Validation = require('../../../classes/Validation')
const HttpError = require('../../../classes/HttpError')
const dayjs = require('dayjs')

class PurchaseHistory {
    
    /**
     * Obtiene el historial de compras de un producto específico
     * @param {Object} payload - Parámetros de búsqueda
     * @returns {Promise<Array>} - Lista de compras del producto
     */
    async getProductPurchaseHistory(payload) {
        try {
            const { 
                company_id, 
                product_id, 
                date_from, 
                date_to,
                limit = 50,
                page = 1
            } = payload

            // Validaciones
            const validCompanyId = Validation.oid(company_id, 'ID de empresa inválido')
            const validProductId = Validation.oid(product_id, 'ID de producto inválido')

            // Construir filtros de fecha
            let dateFilter = {}
            if (date_from || date_to) {
                dateFilter.createdAt = {}
                if (date_from) {
                    dateFilter.createdAt.$gte = dayjs(date_from).startOf('day').toDate()
                }
                if (date_to) {
                    dateFilter.createdAt.$lte = dayjs(date_to).endOf('day').toDate()
                }
            }

            // Buscar líneas de compra del producto
            const purchaseLines = await PurchaseLine.find({
                company: validCompanyId,
                item_id: validProductId,
                ...dateFilter
            })
            .populate({
                path: 'invoice_id',
                model: 'Purchase',
                select: {
                    consecutive: 1,
                    invoice_number: 1,
                    billing_date: 1,
                    date_received: 1,
                    method_payment: 1,
                    total: 1,
                    provider: 1,
                    created_by: 1,
                    createdAt: 1
                },
                populate: {
                    path: 'provider',
                    select: { name: 1, business_name: 1 }
                }
            })
            .sort({ createdAt: -1 })
            .limit(parseInt(limit))
            .skip((parseInt(page) - 1) * parseInt(limit))
            .lean()

            // Formatear los datos para el frontend
            const formattedHistory = purchaseLines
                .filter(line => line.invoice_id) // Filtrar líneas sin factura asociada
                .map(line => {
                    const purchase = line.invoice_id
                    const provider = purchase.provider || {}
                    
                    return {
                        _id: line._id,
                        purchase_id: purchase._id,
                        consecutive: purchase.consecutive,
                        invoice_number: purchase.invoice_number || `#${purchase.consecutive}`,
                        
                        // Información del proveedor
                        provider: {
                            _id: provider._id,
                            name: provider.name || provider.business_name || 'Proveedor no especificado'
                        },
                        
                        // Fechas
                        billing_date: purchase.billing_date,
                        date_received: purchase.date_received,
                        purchase_date: purchase.createdAt,
                        
                        // Información del producto en esta compra
                        product: {
                            name: line.name,
                            quantity: line.invoiced_quantity,
                            unit_cost: line.subtotal / line.invoiced_quantity,
                            subtotal: line.subtotal,
                            iva: line.iva.amount,
                            total: line.total
                        },
                        
                        // Información de la compra
                        method_payment: purchase.method_payment,
                        purchase_total: purchase.total,
                        
                        // Usuario que registró
                        created_by: purchase.created_by || { name: 'Usuario no especificado' }
                    }
                })

            // Calcular totales
            const totals = formattedHistory.reduce((acc, item) => {
                acc.total_quantity += item.product.quantity
                acc.total_cost += item.product.total
                acc.total_purchases += 1
                return acc
            }, {
                total_quantity: 0,
                total_cost: 0,
                total_purchases: 0,
                average_cost: 0
            })

            // Calcular costo promedio
            if (totals.total_quantity > 0) {
                totals.average_cost = totals.total_cost / totals.total_quantity
            }

            return {
                purchases: formattedHistory,
                totals,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total_records: formattedHistory.length
                }
            }

        } catch (error) {
            console.error('Error obteniendo historial de compras:', error)
            throw new HttpError('Error al obtener el historial de compras del producto', 500)
        }
    }

    /**
     * Obtiene estadísticas de compras de un producto
     * @param {Object} payload - Parámetros de búsqueda
     * @returns {Promise<Object>} - Estadísticas de compras
     */
    async getProductPurchaseStats(payload) {
        try {
            const { company_id, product_id, months = 12 } = payload

            const validCompanyId = Validation.oid(company_id, 'ID de empresa inválido')
            const validProductId = Validation.oid(product_id, 'ID de producto inválido')

            const startDate = dayjs().subtract(months, 'months').startOf('month').toDate()
            const endDate = dayjs().endOf('month').toDate()

            const stats = await PurchaseLine.aggregate([
                {
                    $match: {
                        company: validCompanyId,
                        item_id: validProductId,
                        createdAt: { $gte: startDate, $lte: endDate }
                    }
                },
                {
                    $lookup: {
                        from: 'purchases',
                        localField: 'invoice_id',
                        foreignField: '_id',
                        as: 'purchase'
                    }
                },
                {
                    $unwind: '$purchase'
                },
                {
                    $group: {
                        _id: {
                            year: { $year: '$createdAt' },
                            month: { $month: '$createdAt' }
                        },
                        total_quantity: { $sum: '$invoiced_quantity' },
                        total_cost: { $sum: '$total' },
                        purchase_count: { $sum: 1 },
                        avg_unit_cost: { $avg: { $divide: ['$subtotal', '$invoiced_quantity'] } }
                    }
                },
                {
                    $sort: { '_id.year': -1, '_id.month': -1 }
                }
            ])

            return stats.map(stat => ({
                period: `${stat._id.year}-${String(stat._id.month).padStart(2, '0')}`,
                total_quantity: stat.total_quantity,
                total_cost: stat.total_cost,
                purchase_count: stat.purchase_count,
                avg_unit_cost: stat.avg_unit_cost
            }))

        } catch (error) {
            console.error('Error obteniendo estadísticas de compras:', error)
            throw new HttpError('Error al obtener las estadísticas de compras del producto', 500)
        }
    }
}

module.exports = PurchaseHistory

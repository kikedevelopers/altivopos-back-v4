class ProductWaste {
    
    /**
     * Registrar merma de producto
     * @param {Object} payload - Datos de la merma
     * @returns {Object} - Resultado de la operación
     */
    static async registerWaste(payload) {
        const ProductWasteModel = require('../../../database/models/ProductWaste')
        const ProductModel = require('../../../database/models/Product')
        const Validation = require('../../../classes/Validation')
        
        try {
            let { product_id, quantity, reason, description, company_id, user_id } = (payload || {})

            // Validaciones
            product_id = Validation.oid(product_id, "El identificador del producto es requerido.")
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")
            user_id = Validation.oid(user_id, "El identificador del usuario es requerido.")
            
            quantity = parseFloat(quantity)
            if (isNaN(quantity) || quantity <= 0) {
                throw new Error("La cantidad debe ser un número mayor a 0.")
            }

            if (!reason || !['damaged', 'expired', 'lost', 'theft', 'other'].includes(reason)) {
                throw new Error("El motivo de la merma es requerido y debe ser válido.")
            }

            // Verificar que el producto existe y pertenece a la empresa
            const product = await ProductModel.findOne({
                _id: product_id,
                company: company_id,
                isArchived: false
            })

            if (!product) {
                throw new Error("El producto no existe o no pertenece a la empresa.")
            }

            // Verificar que hay suficiente stock
            if (product.stock < quantity) {
                throw new Error(`Stock insuficiente. Stock actual: ${product.stock}, cantidad solicitada: ${quantity}`)
            }

            // Calcular el impacto en costo
            const cost_impact = product.cost * quantity

            // Crear el registro de merma
            const wasteRecord = new ProductWasteModel({
                product: product_id,
                quantity,
                reason,
                description: description || '',
                cost_impact,
                user: user_id,
                company: company_id
            })

            await wasteRecord.save()

            // Actualizar el stock del producto
            await ProductModel.findByIdAndUpdate(
                product_id,
                { $inc: { stock: -quantity } },
                { new: true }
            )

            // Poblar los datos para la respuesta
            await wasteRecord.populate([
                { path: 'product', select: 'name skucode stock' },
                { path: 'user', select: 'name email' }
            ])

            return {
                waste_record: wasteRecord,
                updated_stock: product.stock - quantity,
                message: `Merma registrada exitosamente. Stock actualizado: ${product.stock - quantity}`
            }

        } catch (error) {
            throw error
        }
    }

    /**
     * Obtener reporte de mermas
     * @param {Object} payload - Filtros para el reporte
     * @returns {Array} - Lista de mermas
     */
    static async getWasteReport(payload) {
        const ProductWasteModel = require('../../../database/models/ProductWaste')
        const Validation = require('../../../classes/Validation')
        const dayjs = require('dayjs')

        try {
            let { company_id, min_date, max_date, product_id, reason, user_id, page = 1, limit = 50 } = (payload || {})

            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.")

            // Construir filtros
            const filters = {
                company: company_id,
                isArchived: false
            }

            // Filtro por producto
            if (product_id) {
                filters.product = Validation.oid(product_id, "El identificador del producto debe ser válido.")
            }

            // Filtro por motivo
            if (reason && ['damaged', 'expired', 'lost', 'theft', 'other'].includes(reason)) {
                filters.reason = reason
            }

            // Filtro por usuario
            if (user_id) {
                filters.user = Validation.oid(user_id, "El identificador del usuario debe ser válido.")
            }

            // Filtros de fecha
            if (min_date || max_date) {
                filters.createdAt = {}
                
                if (min_date) {
                    const startDate = dayjs(min_date).startOf('day').toDate()
                    filters.createdAt.$gte = startDate
                }
                
                if (max_date) {
                    const endDate = dayjs(max_date).endOf('day').toDate()
                    filters.createdAt.$lte = endDate
                }
            }

            // Paginación
            const skip = (parseInt(page) - 1) * parseInt(limit)

            // Consulta simplificada
            const [wastes, totalCount, summary] = await Promise.all([
                // Lista paginada de mermas
                ProductWasteModel.find(filters)
                    .populate('product', 'name skucode cost')
                    .populate('user', 'name email')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(parseInt(limit))
                    .lean(),

                // Conteo total
                ProductWasteModel.countDocuments(filters),

                // Resumen estadístico simplificado
                ProductWasteModel.aggregate([
                    { $match: filters },
                    {
                        $group: {
                            _id: null,
                            total_quantity: { $sum: '$quantity' },
                            total_cost_impact: { $sum: '$cost_impact' },
                            total_records: { $sum: 1 }
                        }
                    }
                ])
            ])

            return {
                wastes,
                pagination: {
                    current_page: parseInt(page),
                    total_pages: Math.ceil(totalCount / parseInt(limit)),
                    total_records: totalCount,
                    per_page: parseInt(limit)
                },
                summary: summary[0] || {
                    total_quantity: 0,
                    total_cost_impact: 0,
                    total_records: 0
                }
            }

        } catch (error) {
            throw error
        }
    }
}

module.exports = ProductWaste

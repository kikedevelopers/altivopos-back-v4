const MongoSession = require("../../../../../classes/MongoSession")
const Validation = require("../../../../../classes/Validation")

module.exports = class CloseOrder extends MongoSession {
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #model_product = require('../../../../../database/models/Product')

    #mongoose = require('mongoose')
    #isValidObjectId = this.#mongoose.isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #Consecutive = require("../../../../../classes/Consecutive")

    constructor({ session, enable_session_usage=true }){
        super(session, enable_session_usage)
    }

    /**
     * Ejecuta el proceso de cierre de orden
     * @param {Object} params - Parámetros para cerrar la orden
     * @param {string} params.order_id - ID de la orden a cerrar
     * @param {string} params.company_id - ID de la compañía
     * @param {string} params.observations - Observaciones de la orden
     * @param {string} [params.branch] - ID de la sucursal (opcional)
     * @param {number} params.discount - Descuento aplicado a la orden
     * @param {string} params.discount_type - Tipo de descuento ("amount" o "percentage")
     * @returns {Promise<Object>} - Orden transformada en remisión
     */
    async exec({ order_id, company_id, observations = "", discount = 0, discount_type = "amount", branch = undefined }) {
        await this.startTransaction()
        try {
            // Validar IDs temprano para evitar operaciones innecesarias
            const order_oid = Validation.oid(order_id, "El identificador del pedido es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")
            const branch_oid = (branch && this.#isValidObjectId(branch)) ? Validation.oid(branch, "El identificador de la sucursal no es válido.") : undefined

            // Optimizar la consulta usando lean() inicialmente para reducir coste de memoria
            // y solo convertir a documento si es necesario
            const orderQuery = await this.#model_invoice.findOne({
                _id: order_oid,
                company: company_oid,
                invoice_type: "order",
                isArchived: false
            })
            .select({ _id: 1, company: 1 }) // Consulta preliminar ligera
            .lean()
            .session(this.session)

            // Verificar existencia de la orden antes de continuar
            if (!orderQuery || !this.#isValidObjectId(orderQuery._id)) {
                throw new this.#HttpError("Pedido no encontrado.", 404, 'ORDER_NOT_FOUND')
            }
            
            // Obtener el documento completo solo después de validar
            const order = await this.#model_invoice.findById(orderQuery._id)
                .session(this.session)

            // Descontar inventario para productos compuestos según recetas (en gramos)
            const lines = await this.#model_invoice_lines.find({
                invoice_id: order._id,
                company: order.company
            }).select({ item_id: 1, invoiced_quantity: 1 }).lean().session(this.session)

            if (Array.isArray(lines) && lines.length > 0) {
                const itemIds = [...new Set(lines.map(l => String(l.item_id)))]
                const products = await this.#model_product.find({
                    _id: { $in: itemIds },
                    company: order.company
                }).select({ _id: 1, isCompound: 1, recipes: 1 }).lean().session(this.session)

                const prodMap = new Map(products.map(p => [String(p._id), p]))

                // Acumular consumo por producto simple de recetas (insumos en gramos)
                const consumption = new Map() // simple_id => grams
                for (const line of lines) {
                    const prod = prodMap.get(String(line.item_id))
                    if (prod && prod.isCompound === true && Array.isArray(prod.recipes)) {
                        for (const r of prod.recipes) {
                            const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0
                            const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                            const need = units * qty // gramos totales
                            if (need > 0) {
                                const key = String(r.item_id)
                                consumption.set(key, (consumption.get(key) || 0) + need)
                            }
                        }
                    }
                }

                if (consumption.size > 0) {
                    // Descontar con bulkWrite
                    const ops = [...consumption.entries()].map(([sid, need]) => ({
                        updateOne: {
                            filter: { _id: sid, company: order.company },
                            update: { $inc: { stock: -need } }
                        }
                    }))
                    if (ops.length > 0) {
                        await this.#model_product.bulkWrite(ops, { session: this.session, ordered: true })
                    }
                }

                // Descontar inventario para productos simples (por unidades)
                const simpleConsumption = new Map()
                for (const line of lines) {
                    const prod = prodMap.get(String(line.item_id))
                    if (prod && prod.isCompound !== true) {
                        const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                        if (qty > 0) {
                            const key = String(line.item_id)
                            simpleConsumption.set(key, (simpleConsumption.get(key) || 0) + qty)
                        }
                    }
                }

                if (simpleConsumption.size > 0) {
                    const simpleOps = [...simpleConsumption.entries()].map(([pid, need]) => ({
                        updateOne: {
                            filter: { _id: pid, company: order.company },
                            update: { $inc: { stock: -need } }
                        }
                    }))
                    if (simpleOps.length > 0) {
                        await this.#model_product.bulkWrite(simpleOps, { session: this.session, ordered: true })
                    }
                }
            }

            // Configurar número consecutivo de remisión usando una instancia reutilizable
            const consecutive = new this.#Consecutive({
                mongoose_model: this.#model_invoice,
                consecutive_field: "remission_number",
                extend_filter: {
                    invoice_type: "remission",
                }
            })

            // Asignar número de remisión y actualizar tipo en una sola operación
            order.remission_number = await consecutive.assign(order.company)
            order.invoice_type = "remission"
            order.observations = observations || ""

            // Persistir sucursal si llega en el payload
            if (branch_oid) {
                order.branch = branch_oid
            }
            
            // Aplicar descuento si se especifica
            if (order.sale_context === 'branch_cost') {
                order.discount = 0
                order.total = order.subtotal
            } else if (discount > 0) {
                let discountAmount = 0
                if (discount_type === "percentage") {
                    discountAmount = order.subtotal * (discount / 100)
                } else {
                    discountAmount = discount
                }
                
                // Actualizar campos de descuento y total
                order.discount = discountAmount
                order.total = order.subtotal - discountAmount
            }
            
            // Calcular saldo pendiente basado en el total y pagos existentes
            if (!order.balance || order.balance === 0) {
                order.balance = order.total
            }
            
            // Guardar cambios en la base de datos
            await order.save({ session: this.session })
            await this.commitTransaction()
            
            // Invalidar caché de Redis para esta factura
            const Redis = require('../../../../../classes/Redis')
            await Redis.delete(`invoice_data_${company_oid}:${order_oid}`)

            return order
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }
}
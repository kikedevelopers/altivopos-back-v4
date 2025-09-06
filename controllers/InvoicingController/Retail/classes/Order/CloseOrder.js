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
     * @returns {Promise<Object>} - Orden transformada en remisión
     */
    async exec({ order_id, company_id }) {
        await this.startTransaction()
        try {
            // Validar IDs temprano para evitar operaciones innecesarias
            const order_oid = Validation.oid(order_id, "El identificador del pedido es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")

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
                }).select({ _id: 1, isCompound: 1, recipes: 1, sell_out_of_stock: 1 }).lean().session(this.session)

                const prodMap = new Map(products.map(p => [String(p._id), p]))

                // Acumular consumo por producto simple de recetas (insumos en gramos)
                const consumption = new Map() // simple_id => grams
                for (const line of lines) {
                    const prod = prodMap.get(String(line.item_id))
                    if (prod && prod.isCompound === true && Array.isArray(prod.recipes)) {
                        // Si el producto se vende sin control de inventario, no consumir insumos
                        if (prod.sell_out_of_stock === true) continue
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
                    // Validar stock suficiente para insumos
                    const simpleIds = [...consumption.keys()]
                    const simples = await this.#model_product.find({
                        _id: { $in: simpleIds },
                        company: order.company
                    }).select({ _id: 1, stock: 1 }).lean().session(this.session)
                    const stockMap = new Map(simples.map(s => [String(s._id), Number(s.stock) || 0]))

                    for (const [sid, need] of consumption.entries()) {
                        const current = stockMap.get(sid) ?? 0
                        if (current < need) {
                            throw new this.#HttpError(`Stock insuficiente para insumo ${sid}. Requerido: ${need}, Disponible: ${current}.`, 400, 'INSUFFICIENT_STOCK')
                        }
                    }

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
                        // Si el producto se vende sin control de inventario, no consumir stock
                        if (prod.sell_out_of_stock === true) continue
                        const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0
                        if (qty > 0) {
                            const key = String(line.item_id)
                            simpleConsumption.set(key, (simpleConsumption.get(key) || 0) + qty)
                        }
                    }
                }

                if (simpleConsumption.size > 0) {
                    const simpleProdIds = [...simpleConsumption.keys()]
                    const simpleStocks = await this.#model_product.find({
                        _id: { $in: simpleProdIds },
                        company: order.company
                    }).select({ _id: 1, stock: 1 }).lean().session(this.session)
                    const stockMapSimple = new Map(simpleStocks.map(s => [String(s._id), Number(s.stock) || 0]))

                    for (const [pid, need] of simpleConsumption.entries()) {
                        const current = stockMapSimple.get(pid) ?? 0
                        if (current < need) {
                            throw new this.#HttpError(`Stock insuficiente para producto ${pid}. Requerido: ${need}, Disponible: ${current}.`, 400, 'INSUFFICIENT_STOCK')
                        }
                    }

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
            
            // Calcular saldo pendiente basado en el total y pagos existentes
            if (!order.balance || order.balance === 0) {
                order.balance = order.total
            }
            
            // Guardar cambios en la base de datos
            await order.save({ session: this.session })
            await this.commitTransaction()

            return order
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }
}
const Validation = require("../../../../../classes/Validation")

module.exports = class CloseOrder {
    constructor(props) {
        const { REDIS_KEY_ORDER_DATA = "" } = (props || {})
        this.REDIS_KEY_ORDER_DATA = REDIS_KEY_ORDER_DATA
    }

    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #model_product = require('../../../../../database/models/Product')

    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #Consecutive = require("../../../../../classes/Consecutive")
    #registerUserAction = require('../../../../../utils/registerUserAction')

    #redis = require('../../../../../classes/Redis')
    #REDIS_CONSECUTIVE_KEY = "remission_number"

    async exec({ order_id, company_id, observations = "" }) {
        try {

            const order_oid = Validation.oid(order_id, "El identificador del pedido es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")

            let order = await this.getOrder(order_oid, company_oid)

            if ((this.#isValidObjectId(order?._id) === false)) throw new this.#HttpError("Pedido no encontrado.", 400, 'VALIDATION_ERROR')
            if (order.invoice_type === "remission") throw new this.#HttpError("El pedido ya es una remisión.", 400, 'VALIDATION_ERROR')

            // Descontar inventario para productos compuestos según recetas (en gramos)
            const lines = await this.#model_invoice_lines.find({
                invoice_id: order._id,
                company: order.company
            }).select({ item_id: 1, invoiced_quantity: 1 }).lean()

            if (Array.isArray(lines) && lines.length > 0) {
                const itemIds = [...new Set(lines.map(l => String(l.item_id)))];
                const products = await this.#model_product.find({
                    _id: { $in: itemIds },
                    company: order.company
                }).select({ _id: 1, isCompound: 1, recipes: 1 }).lean()

                const prodMap = new Map(products.map(p => [String(p._id), p]));

                const consumption = new Map(); // simple_id => grams
                for (const line of lines) {
                    const prod = prodMap.get(String(line.item_id));
                    if (prod && prod.isCompound === true && Array.isArray(prod.recipes)) {
                        for (const r of prod.recipes) {
                            const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0;
                            const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0;
                            const need = units * qty; // gramos totales
                            if (need > 0) {
                                const key = String(r.item_id);
                                consumption.set(key, (consumption.get(key) || 0) + need);
                            }
                        }
                    }
                }

                if (consumption.size > 0) {
                    // Permitir stock negativo: no validar disponibilidad previa, solo descontar
                    const ops = [...consumption.entries()].map(([sid, need]) => ({
                        updateOne: {
                            filter: { _id: sid, company: order.company },
                            update: { $inc: { stock: -need } }
                        }
                    }));
                    if (ops.length > 0) {
                        await this.#model_product.bulkWrite(ops, { ordered: true });
                    }
                }

                // Descontar inventario para productos simples (por unidades)
                const simpleConsumption = new Map();
                for (const line of lines) {
                    const prod = prodMap.get(String(line.item_id));
                    if (prod && prod.isCompound !== true) {
                        // Si el producto se vende sin control de inventario, no consumir stock
                        const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0;
                        if (qty > 0) {
                            const key = String(line.item_id);
                            simpleConsumption.set(key, (simpleConsumption.get(key) || 0) + qty);
                        }
                    }
                }

                if (simpleConsumption.size > 0) {
                    // Permitir stock negativo: no validar disponibilidad previa, solo descontar
                    const simpleOps = [...simpleConsumption.entries()].map(([pid, need]) => ({
                        updateOne: {
                            filter: { _id: pid, company: order.company },
                            update: { $inc: { stock: -need } }
                        }
                    }));
                    if (simpleOps.length > 0) {
                        await this.#model_product.bulkWrite(simpleOps, { ordered: true });
                    }
                }
            }

            // Registrar acción
            await this.#registerUserAction({
                company_id: company_oid,
                user_id: order.created_by._id,
                action_type: 'close_order_restaurant',
                action_details: {
                    order_id: order._id,
                    total: order.total
                }
            });

            const consecutive = await this.#assignConsecutive(company_oid)
            console.timeEnd("Assign consecutive")

            // Recalcular balance incluyendo propina
            const tip = order.tip || 0
            const newBalance = order.total + tip

            const set_operation = {
                invoice_type: "remission",
                remission_number: consecutive,
                observations: observations || "",
                balance: newBalance
            }
            const order_updated = await this.#model_invoice.updateOne({
                _id: order_oid,
                company: company_oid
            }, {
                $set: set_operation
            }, { lean: true })

            if ((order_updated.modifiedCount === 0)) throw new this.#HttpError("No se pudo actualizar el pedido.", 400, 'VALIDATION_ERROR')

            order = { ...order, ...set_operation }

            await this.#redis.set(this.REDIS_KEY_ORDER_DATA, order, 300)

            // Obtener información del domicilio si existe
            const shipping_model = require('../../../../../database/models/DeliveryShipping')
            const delivery_shipping = await shipping_model
                .findOne({ company: company_oid, invoice: order_oid, isArchived: false })
                .select({ invoice: 1, delivery: 1, payer_mode: 1, amount: 1, balance: 1 })
                .populate([{ path: 'delivery', select: { name: 1 } }])
                .lean()

            if (delivery_shipping) {
                order.delivery_shipping = delivery_shipping
            }

            return order
        } catch (error) {
            await this.#redis.delete(this.REDIS_KEY_ORDER_DATA)
            await this.#redis.delete(`${this.#REDIS_CONSECUTIVE_KEY}:${company_id}`)
            throw error
        }
    }

    async #assignConsecutive(company_id) {
        const REDIS_CONSECUTIVE_KEY = `${this.#REDIS_CONSECUTIVE_KEY}:${company_id}`

        const redis_consecutive = await this.#redis.get(REDIS_CONSECUTIVE_KEY)
        if (redis_consecutive) {
            await this.#redis.set(REDIS_CONSECUTIVE_KEY, (redis_consecutive + 1), 600)
            return redis_consecutive
        }

        const new_consecutive = new this.#Consecutive({
            mongoose_model: this.#model_invoice,
            consecutive_field: "remission_number",
            extend_filter: {
                invoice_type: "remission",
            }
        })

        const consecutive = await new_consecutive.assign(company_id)
        await this.#redis.set(REDIS_CONSECUTIVE_KEY, (consecutive + 1), 600) // 10 minutos en caché
        return consecutive
    }

    async getOrder(order_id, company_id) {
        console.time("Find order")
        const REDIS_ORDER_KEY = this.REDIS_KEY_ORDER_DATA

        const redis_order = await this.#redis.get(REDIS_ORDER_KEY)
        if (redis_order) {
            console.timeEnd("Find order")
            return redis_order
        }

        const order = await this.#model_invoice.findOne({
            _id: order_id,
            company: company_id,
            invoice_type: "order",
            isArchived: false
        })
            .populate([
                {
                    path: "invoice_payments",
                    match: { isArchived: false },
                    select: "amount isArchived",
                },
                {
                    path: "invoice_lines",
                    select: "_id name invoiced_quantity subtotal total",
                    options: { lean: true }
                },
                {
                    path: "company",
                    select: "name"
                },
                {
                    path: "customer",
                    select: "name"
                },
                {
                    path: "table",
                    select: "name"
                }
            ])
            .lean()
        console.timeEnd("Find order")
        await this.#redis.set(REDIS_ORDER_KEY, order, 300) // 5 minutos en caché
        return order
    }
}
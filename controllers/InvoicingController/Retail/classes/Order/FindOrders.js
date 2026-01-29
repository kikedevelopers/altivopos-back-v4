module.exports = class FindOrders {
    constructor({ company_id, order_id }) {
        this.company_id = company_id
        this.order_id = order_id
    }

    #invoice_models = require('../../../../../database/models/Invoices')
    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #dayjs = require('dayjs')


    async one({ company_id, order_id }) {
        try {
            const company_oid = this.#company_oid(company_id)
            const order_oid = this.#order_oid(order_id)

            const order = await this.#invoice_models.findOne({ 
                _id: order_oid, 
                company: company_oid, 
                invoice_type: "order",
                isArchived: false
            })
                .populate({
                    path: 'customer',
                    select: { name: 1, email: 1, phone_number: 1, address: 1, business_name: 1, balance: 1, has_credit_enabled: 1, credit_limit: 1, document_number: 1 }
                })
                .populate({
                    path: 'invoice_lines',
                    select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
                })
                .populate({
                    path: 'table',
                    select: { name: 1 }
                })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            // Debug: si no se encuentra, verificar por qué
            if (!order) {
                const rawInvoice = await this.#invoice_models.findOne({ _id: order_oid })
                    .select({ invoice_type: 1, isArchived: 1, company: 1 })
                    .lean()
                if (rawInvoice) {
                    console.log(`[GetOrder] Pedido ${order_oid} encontrado pero no coincide filtros:`, {
                        invoice_type: rawInvoice.invoice_type,
                        isArchived: rawInvoice.isArchived,
                        company: rawInvoice.company,
                        expected_company: company_oid
                    })
                } else {
                    console.log(`[GetOrder] Pedido ${order_oid} no existe en la base de datos`)
                }
            }

            return order
        } catch (error) {
            throw error
        }
    }

    async getRestaurantOrders({ company_id }) {
        try {
            const company_oid = this.#company_oid(company_id)

            const init_date = this.#dayjs().startOf("day").toDate()
            const end_date = this.#dayjs().endOf("day").toDate()

            const orders = this.#invoice_models.find({
                company: company_oid,
                invoice_type: "order",
                isArchived: false,
                createdAt: {
                    $gt: init_date,
                    $lt: end_date,
                }
            })
                .select({ invoice_type: 1, order_number: 1, subtotal: 1, discount: 1, total: 1, created_by: 1, createdAt: 1 })
                .sort({ createdAt: -1 })
                .lean()

            return orders
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id) {
        const company_oid = company_id || this.company_id
        if ((this.#isValidObjectId(company_oid) === false)) {
            throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        }
        return company_oid
    }

    #order_oid(order_id) {
        const order_oid = order_id || this.order_id
        if ((this.#isValidObjectId(order_oid) === false)) {
            throw new this.#HttpError("El identificador del pedido es requerido.", 400, 'VALIDATION_ERROR')
        }
        return order_oid
    }
}
module.exports = class FindOrders {
    constructor({ company_id, order_id }) {
        this.company_id = company_id
        this.order_id = order_id
    }

    #invoice_models = require('../../../../../database/models/Invoices')
    #shipping_model = require('../../../../../database/models/DeliveryShipping')
    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #dayjs = require('dayjs')

    async one(params = {}) {
        // Usar los valores del constructor si no vienen en los parámetros
        const company_id = params.company_id || this.company_id;
        const order_id = params.order_id || this.order_id;

        try {
            const company_oid = this.#company_oid(company_id)
            const order_oid = this.#order_oid(order_id)

            const order = await this.#invoice_models.findOne({ _id: order_oid, company: company_oid, invoice_type: "order" })
                .populate({
                    path: 'invoice_lines',
                    select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
                })
                .populate({
                    path: 'table',
                    select: { name: 1 }
                })
                .populate({
                    path: 'customer',
                    select: { name: 1, email: 1, phone_number: 1, address: 1, business_name: 1, balance: 1, has_credit_enabled: 1, credit_limit: 1 }
                })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return order
        } catch (error) {
            throw error
        }
    }

    async getRestaurantOrders(params = {}) {
        // Usar el company_id del constructor si no viene en los parámetros
        const company_id = params.company_id || this.company_id;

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

    async getOrders(params = {}) {
        // Usar el company_id del constructor si no viene en los parámetros
        const { start_date, end_date, filter_user_id } = params;
        const company_id = params.company_id || this.company_id;
        try {
            const company_oid = this.#company_oid(company_id)

            // Si no se proporcionan fechas, usar el día actual
            const init_date = start_date
                ? this.#dayjs(start_date).startOf("day").toDate()
                : this.#dayjs().startOf("day").toDate()

            const final_date = end_date
                ? this.#dayjs(end_date).endOf("day").toDate()
                : this.#dayjs().endOf("day").toDate()

            const query = {
                company: company_oid,
                invoice_type: "order",
                createdAt: {
                    $gte: init_date,
                    $lte: final_date,
                },
                ...(filter_user_id && this.#isValidObjectId(filter_user_id) ? {
                    $or: [
                        { created_by: filter_user_id },
                        { 'created_by._id': filter_user_id },
                    ]
                } : {}),
            }

            const orders = await this.#invoice_models.find(query)
                .select({ company: 0, updatedAt: 0 })
                .sort({ createdAt: -1, isArchived: 1 })
                .populate({
                    path: 'customer',
                    select: { _id: 1, name: 1 }
                })
                .populate({
                    path: 'table',
                    select: { _id: 1, name: 1 }
                })
                .populate({
                    path: 'invoice_lines',
                    select: { company: 0, updatedAt: 0 }
                })
                .lean()

            const invoiceIds = (orders || []).map((o) => o?._id).filter(Boolean)
            if (invoiceIds.length === 0) return orders

            const shippings = await this.#shipping_model
                .find({ company: company_oid, invoice: { $in: invoiceIds }, isArchived: false })
                .select({ invoice: 1, delivery: 1, payer_mode: 1, amount: 1, balance: 1 })
                .populate([{ path: 'delivery', select: { name: 1 } }])
                .lean()

            const shippingByInvoiceId = (shippings || []).reduce((acc, row) => {
                acc[String(row.invoice)] = row
                return acc
            }, {})

            return (orders || []).map((o) => ({
                ...o,
                delivery_shipping: shippingByInvoiceId[String(o?._id)] || null,
            }))
        } catch (error) {
            throw error
        }
    }

    async getRemissionById(params = {}) {
        // Usar los valores del constructor si no vienen en los parámetros
        const company_id = params.company_id || this.company_id;
        const order_id = params.order_id || this.order_id;

        try {
            const company_oid = this.#company_oid(company_id)
            const order_oid = this.#order_oid(order_id)

            const invoice = await this.#invoice_models.findOne({ _id: order_oid, company: company_oid, invoice_type: "remission" })
                .populate([{
                    path: 'invoice_lines',
                    select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
                },
                {
                    path: 'table',
                    select: { name: 1 }
                },
                {
                    path: 'customer',
                    select: { name: 1, email: 1, phone_number: 1, address: 1, business_name: 1 }
                },
                {
                    path: 'invoice_payments',
                    select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
                }
                ])
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return invoice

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
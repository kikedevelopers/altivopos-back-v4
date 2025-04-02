module.exports = class FindRemissions {
    constructor({ company_id, order_id, session }){
        this.company_id = company_id
        this.order_id = order_id
        this.session = session
    }

    #invoice_models = require('../../../../../database/models/Invoices')
    #Validation = require('../../../../../classes/Validation')
    #dayjs = require('dayjs')

    async one({ company_id, remission_id }){
        try {
            const company_oid = this.#Validation.oid(company_id, "El identificador del negocio es requerido.")
            const remission_oid = this.#Validation.oid(remission_id, "El identificador de la remisión es requerido.")

            const remission = await this.#invoice_models.findOne({
                _id: remission_oid,
                company: company_oid,
                invoice_type: "remission"
            })
            .populate({
                path: 'customer',
                select: { name: 1 }
            })
            .populate({
                path: 'invoice_lines',
                select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
            })
            .populate({
                path: 'invoice_payments',
                select: { invoice_id: 0, company: 0, updatedAt: 0, ref_model: 0 }
            })
            .populate({
                path: 'table',
                select: { name: 1 }
            })
            .select({ updatedAt: 0, company: 0 })
            .session(this.session)
            .lean()

            if( Boolean(remission) === true ) {
                remission.total_payments = remission.invoice_payments.reduce((total, payment) => (payment?.isArchived === true) ? (total + 0) : (total + (payment?.amount || 0)), 0)
            }

            return remission
        } catch (error) {
            throw error
        }
    }

    async restaurant_UserSales({ company_id, user_id }){
        try {
            const company_oid = this.#Validation.oid(company_id, "El identificador del negocio es requerido.")
            const user_oid = this.#Validation.oid(user_id, "El identificador del usuario es requerido.")
            const start_date = this.#dayjs().startOf('day').toDate()
            const end_date = this.#dayjs().endOf('day').toDate()

            const remissions = await this.#invoice_models.find({
                company: company_oid,
                'created_by._id': user_oid,
                isArchived: false,
                invoice_type: "remission",
                createdAt: {
                    $gte: start_date,
                    $lte: end_date
                }
            })
            .sort({ remission_number: -1 })
            .select({ remission_number: 1, balance: 1, total: 1, discount: 1, subtotal: 1, invoice_type: 1, createdAt: 1, customer: 1, created_by: 1 })
            .lean()

            return remissions
        } catch (error) {
            throw error
        }
    }
}
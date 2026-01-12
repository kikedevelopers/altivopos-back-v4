module.exports = class FindRemissions {
    constructor({ company_id, order_id, session }){
        this.company_id = company_id
        this.order_id = order_id
        this.session = session
    }

    #invoice_models = require('../../../../../database/models/Invoices')
    #Validation = require('../../../../../classes/Validation')
    #dayjs = require('dayjs')

    /**
     * Obtiene una remisión completa con todos sus datos relacionados
     * @param {Object} params - Parámetros de búsqueda
     * @returns {Promise<Object>} - Remisión con datos completos
     */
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
                select: { name: 1, identification: 1, email: 1, phone_number: 1, document_number: 1 }
            })
            .populate({
                path: 'invoice_lines',
                select: { invoice_id: 0, company: 0, createdAt: 0, updatedAt: 0 }
            })
            .populate({
                path: 'invoice_payments',
                select: { invoice_id: 0, company: 0, updatedAt: 0, ref_model: 0 },
                options: { sort: { createdAt: -1 } }
            })
            .populate({
                path: 'table',
                select: { name: 1 }
            })
            .select('_id balance total subtotal discount remission_number order_number invoice_type method_payment isArchived createdAt created_by credit_info electronic_document invoice_lines invoice_payments customer table observations')
            .session(this.session)
            .lean()

            if (remission) {
                remission.total_payments = remission.invoice_payments.reduce(
                    (total, payment) => payment?.isArchived ? total : (total + (payment?.amount || 0)), 
                    0
                )
                
                remission.payment_percentage = remission.total > 0 
                    ? Math.min(100, (remission.total_payments / remission.total) * 100)
                    : 0
                
                remission.has_electronic_invoice = Boolean(remission.electronic_document?.cufe)
                
                remission.is_credit = Boolean(remission.credit_info?.is_credit)
                
                remission.is_fully_paid = remission.balance <= 0 || remission.total_payments >= remission.total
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
            .select('remission_number balance total discount subtotal invoice_type createdAt customer created_by electronic_document credit_info observations')
            .lean()

            return remissions
        } catch (error) {
            throw error
        }
    }
}
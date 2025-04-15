
module.exports = class Remission {
    constructor(props){
        const { session, enable_session_usage=true } = (props || {})
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    static async getOne(payload, config){
        const { session } = (config || {})
        const FindRemissions = require('./FindRemissions')
        const findRemissions = new FindRemissions({ session })
        return await findRemissions.one(payload)
    }

    static async updateElectronicInvoiceData(payload, config){
        try {
            const { session } = (config || {})

            const UpdateElectronicInvoiceData = require('./UpdateElectronicInvoiceData')
            const updateElectronicInvoiceData = new UpdateElectronicInvoiceData({ session })
            return await updateElectronicInvoiceData.exec(payload)
        } catch (error) {
            throw error
        }
    }

    static async assignCreditDueDate(payload, config){
        const dayjs = require('dayjs')
        const Invoicing = require('../../../classes/Invoicing')
        const Validation = require('../../../../../classes/Validation')
        const HttpError = require('../../../../../classes/HttpError')
        const Invoices = require('../../../../../database/models/Invoices')
        const CreditInfoValidate = require('./CreditInfoValidate');

        try {
            const { session } = (config || {})
            let { invoice_id, company_id, expiration_date, user } = (payload || {})

            invoice_id = Validation.oid(invoice_id, 'El identificador de la factura no es valido.')
            company_id = Validation.oid(company_id, 'El identificador del negocio no es valido.')

            const details = await Invoicing.invoiceDetails({
                invoice_id, company_id
            }, {
                session,
                extend_filters: {
                    invoice_type: 'remission'
                }
            })
            
            Validation.oid(details?._id, "No se encontró una factura valida.")
            
            const { payments=[], balance=0, total=0 } = (details || {})
            const totalize_payments = payments.reduce((acc, payment) => {
                const { isArchived=false, amount=0 } = (payment || {})
                if( (isArchived === false) ){
                    return (acc+amount)
                }
                return (acc+0)
            }, 0)

            if( ((balance === 0) || (totalize_payments === total)) ) throw new HttpError('Esta factura ya cuenta con pago/s por el monto total, no es posible convertir en crédito.')
            
            const isValidFormatDate = [dayjs(expiration_date, 'DD-MM-YYYY').isValid(), dayjs(expiration_date).isValid()]
            const date = (isValidFormatDate[0] === true) ? dayjs(expiration_date, 'DD-MM-YYYY') : dayjs(expiration_date)
            const isValidDateRage = date.isAfter(dayjs().subtract(1, 'day'), 'day')

            if( isValidDateRage === false ) throw new HttpError('El rango de fecha de vencimiento para un crédito no debe ser inferior al dia actual.')
            
            const credit_info = CreditInfoValidate.exec({
                expiration_date: date.toISOString(),
                user,
                company_id
            })


            const update_result = await Invoices.updateOne({ _id: invoice_id, company: company_id }, {
                $set: { credit_info }
            })
            .session(session)
            .lean()

            return ((update_result?.modifiedCount === 1) && (update_result?.matchedCount === 1))

        } catch (error) {
            throw error
        }
    }
}
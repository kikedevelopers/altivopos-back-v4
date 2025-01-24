module.exports = class EnterPayment {

    constructor({ session=undefined, invoice_id="", company_id="" }) {
        this.model_invoice_payments= require('../../../../database/models/InvoicePayments');
        this.model_invoice= require('../../../../database/models/Invoices');
        this.HttpError = require('../../../../classes/HttpError');

        this.session = session

        this.company_id = company_id;
        this.invoice_id = invoice_id;
    }

    async exec({ company_id="", invoice_id="", payments=[], user=null }){
        try {
            payments = payments.map((payment) => ({...payment, invoice_id, company: company_id, registeredBy: user }) )
            const ValidatePayments = require('./ValidatePayments')
            const validatePayments = new ValidatePayments()
            payments = validatePayments.validate(payments)

            this.company_id = company_id;
            this.invoice_id = invoice_id;
            await this.#registerPayments(payments)

            return await this.#getResp()
        } catch (error) {
            throw error
        }

    }

    defInvoicePaymentMethod({ createdAt, balance, method_payment }, config){
        const dayjs = require('dayjs')
        const { autoAssign=false } = (config || {})
        let def_method_payment = ""
        if( dayjs(createdAt).isValid() === false ) throw new this.HttpError("La fecha de la factura es inválida.", 400)
        const itsToday = dayjs(createdAt).format("DD-MM-YYYY") === dayjs().format("DD-MM-YYYY")

        if( (itsToday === true) ){ // Si la factura es de hoy

            if( (balance <= 0) ) def_method_payment = "cash"; // Si no tiene un saldo pendiente es contado (cash)
            if( (balance > 0) ) def_method_payment = "credit"; // Si tiene un saldo pendiente es crédito (credit)

        } else { // Si la factura no es de días anteriores
            if( Boolean(method_payment) === false ) { // Si la factura no tiene una forma de pago definida
                def_method_payment = "credit" // Se aplica crédito por defecto
            }
        }

        if( autoAssign === true ) {
            (async () => {
                try {
                    await this.model_invoice.updateOne({ _id: this.invoice_id, company: this.company_id }, { $set: { method_payment: def_method_payment } }, { session: this.session })
                }catch(error){
                    throw error
                }
            })()
        }

        return def_method_payment
    }

    async #registerPayments(payments=[]){
        try {
            const { current_balance=0, invoice_payments=[], invoice } = await this.#getCurrentInvoicePayments()
            const total_inserted_payments = payments.reduce((total, payment) => (total+(payment?.amount??0)), 0)

            if( total_inserted_payments <= 0 ) throw new this.HttpError("El monto del pago debe ser mayor a 0.", 400)

            if( total_inserted_payments > current_balance ) throw new this.HttpError("El monto del pago es mayor al saldo pendiente.", 400)
            const new_balance = (current_balance - total_inserted_payments)
            if( new_balance < 0 ) throw new this.HttpError("El monto del pago es mayor al saldo pendiente.", 400)

            const inserted_payments = await this.model_invoice_payments.insertMany(payments, { session: this.session })

            const new_payments_array = (invoice_payments.map(({ _id }) => _id)).concat(inserted_payments.map(({ _id }) => _id))

            const method_payment = this.defInvoicePaymentMethod({ createdAt: invoice?.createdAt, balance: new_balance, method_payment: invoice?.method_payment })
            if( !["cash", "credit"].includes(method_payment) ) throw new this.HttpError("La forma de pago no se pudo definir correctamente.", 400)

            await this.model_invoice.updateOne({ _id: this.invoice_id, company: this.company_id },
                { $set: {
                    invoice_payments: new_payments_array,
                    balance: new_balance,
                    method_payment
                }},
                { session: this.session }
            )

            return new_payments_array
        } catch (error) {
            throw error
        }
    }

    async #getCurrentInvoicePayments(){
        try {
            const invoice = await this.model_invoice.findOne({ _id: this.invoice_id, company: this.company_id })
                .session(this.session)
                .select({ invoice_payments: 1, invoice_type: 1, isArchived: 1, 'invoice_totals.payable_amount': 1, method_payment: 1, createdAt: 1 })
                .populate({
                    path: 'invoice_payments',
                    match: { isArchived: false },
                    select: { amount: 1 },
                })
                .lean()

            const white_list = ["remission"]
            if( Boolean(invoice) === false ) throw new this.HttpError("No se encontró una factura con los identificadores proporcionados.", 400)

            if( !white_list.includes(invoice?.invoice_type) ) throw new this.HttpError("La factura no se encuentra disponible para ingresar pagos.", 400)

            if( Boolean(invoice?.isArchived) === true ) throw new this.HttpError("La factura se encuentra archivada, no es posible ingresar pagos.", 400)

            const { invoice_payments=[], invoice_totals={}, ...rest } = (invoice || {})

            const total_payments = invoice_payments.reduce((total, payment) => (total+(payment?.amount??0)), 0)
            const total_invoice = (invoice_totals?.payable_amount??0)
            const current_balance = (total_invoice-total_payments)

            return {
                invoice: rest,
                invoice_payments,
                total_payments,
                total_invoice,
                current_balance
            }
        } catch (error) {
            throw error
        }
    }

    async #getResp(){
        try {
            const resp = await this.model_invoice.findOne({ _id: this.invoice_id, company: this.company_id })
                .session(this.session)
                .select({ updatedAt: 0, company: 0 })
                .populate({
                    path: 'invoice_payments',
                    select: { amount: 1, means_of_payment: 1, payment_channel: 1, registeredBy: 1, isArchived: 1, },
                })
                .populate({
                    path: 'invoice_lines',
                    select: { updatedAt: 0, createdAt: 0, company: 0, invoice_id: 0 },
                })
                .lean()

            return resp
        } catch (error) {
            throw error
        }
    }

}
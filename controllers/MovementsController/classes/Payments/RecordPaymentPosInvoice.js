const MongoSession = require("../../../../classes/MongoSession")

module.exports = class RegisterPayment extends MongoSession {
    constructor({ session, enable_transaction=true }){
        super(session, enable_transaction)
    }

    #HttpError = require("../../../../classes/HttpError")
    #Validation = require("../../../../classes/Validation")
    #model_typePaymentsMode = require("../../../../database/models/TypePaymentsMode")
    #model_invoices = require("../../../../database/models/Invoices")
    #model_invoicePayments = require("../../../../database/models/InvoicePayments")
    #model_bank = require("../../../../database/models/Bank")
    #Movements = require("../../../FinancialManagementController/classes/Movements")

    async exec(payload){
        await this.startTransaction()
        try {
            let { means_of_payment, amount, company_id, invoice_id, payment_channel, user=null } = (payload || {})

            this.#validateAmount(amount)

            const invoice = await this.#getInvoice({ invoice_id, company_id })
            const { balance=0, invoice_payments=[] } = (invoice || {})

            if (balance <= 0) {
                throw new this.#HttpError("Esta factura ya ha sido pagada completamente.", 400, "INVOICE_ALREADY_PAID")
            }

            const mean_of_payment = await this.#getMeanOfPayment(means_of_payment)
            const { value } = (mean_of_payment || {})

            let payment_received = amount

            if( (amount > balance) && (value !== "cash") ) {
                throw new this.#HttpError("El monto a pagar es mayor al saldo de la factura.", 400, "PAYMENT_EXCEEDS_BALANCE")
            }else{
                amount = Math.min(amount, balance)
            }

            // Recalcular el saldo correctamente como total - totalPayments
            const totalPaymentsAfter = invoice.invoice_payments.reduce(
                (acc, payment) => acc + (payment?.amount || 0), 
                0
            ) + amount
            
            const new_balance = Math.max(0, invoice.total - totalPaymentsAfter)
            
            if( (new_balance < 0) ) throw new this.#HttpError("El monto a pagar es mayor al saldo de la factura.", 400, "NEGATIVE_BALANCE")

            const registered_by = this.#registerBy(user)

            const currentPaymentChanel = (value === "cash") ? registered_by : await this.#getPaymentChanel(value, payment_channel)

            const paymentData = {
                invoice_id,
                company: company_id,
                means_of_payment: mean_of_payment,
                ref_model: this.#getRefModel(mean_of_payment),
                amount,
                registered_by,
                payment_channel: currentPaymentChanel,
                payment_received,
            }

            const payment = await this.#insertPayment(paymentData)

            invoice_payments.push(payment._id)
            invoice.balance = new_balance
            await invoice.save({ session: this.session })

            await new this.#Movements({ session: this.session }).newMovement({
                target: currentPaymentChanel._id,
                movement_type: "sale_payment",
                amount,
                user,
                company_id,
                source: invoice._id,
            })

            // Si la factura es a crédito y tiene cliente, actualizar su balance
            if (invoice.credit_info && invoice.customer?._id) {
                const Customer = require('../../../../database/models/Customer');
                await Customer.updateOne(
                    { _id: invoice.customer._id, company: company_id },
                    { 
                        $inc: { 
                            balance: -amount // Reducir la deuda del cliente por el monto pagado
                        }
                    }
                )
                .session(this.session)
                .lean();
            }

            await this.commitTransaction()
            return payment
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }

    #validateAmount(amount) {
        if (!this.#Validation.isNumber(amount) || amount <= 0) {
            throw new this.#HttpError(
                "El monto a pagar debe ser un valor numérico positivo.", 
                400, 
                "INVALID_AMOUNT"
            )
        }
    }

    async #insertPayment(payload){
        const [payment] = await this.#model_invoicePayments.create([payload], { session: this.session })
        
        if (!payment?._id) {
            throw new this.#HttpError("No se pudo registrar el pago.", 500, "PAYMENT_CREATION_FAILED")
        }
        
        return payment
    }

    async #getInvoice({ invoice_id, company_id }){
        const invoice_oid = this.#Validation.oid(invoice_id, "El identificador de la factura no tiene un formato válido.")
        const company_oid = this.#Validation.oid(company_id, "El identificador del negocio no tiene un formato válido.")

        const invoice = await this.#model_invoices.findOne({
            _id: invoice_oid,
            company: company_oid,
            invoice_type: "remission",
            isArchived: false,
        })
        .populate({
            path: "invoice_payments",
            match: {
                isArchived: false,
            },
            select: { amount: 1 },
            transform: docs => docs.map(doc => ({ 
                _id: doc._id,
                amount: doc.amount
            }))
        })
        .populate({
            path: "customer",
            select: { _id: 1, name: 1, balance: 1 }
        })
        .select({ balance: 1, total: 1, invoice_payments: 1, customer: 1, credit_info: 1 })
        .session(this.session)

        if (!invoice?._id) {
            throw new this.#HttpError("No se encontró la factura.", 404, "INVOICE_NOT_FOUND")
        }

        const totalPayments = invoice.invoice_payments.reduce(
            (acc, payment) => acc + (payment?.amount || 0), 
            0
        )
        
        const calculatedBalance = invoice.total - totalPayments
        
        if (Math.abs(calculatedBalance - invoice.balance) > 0.01) {
            invoice.balance = calculatedBalance
        }

        return invoice
    }

    #registerBy(user=null){
        const user_id = this.#Validation.oid(user?._id, "El identificador del usuario no tiene un formato válido.")
        return {
            _id: user_id,
            name: user?.full_name || user?.name || "Usuario del sistema",
        }
    }

    async #getMeanOfPayment(means_of_payment_id){
        const means_of_payment_oid = this.#Validation.oid(means_of_payment_id, "El identificador del medio de pago no tiene un formato válido.")
        const mean_of_payment = await this.#model_typePaymentsMode.findOne({ _id: means_of_payment_oid }).select({ value: 1, name: 1 }).lean()
        if (!mean_of_payment?._id) {
            throw new this.#HttpError("El medio de pago no existe.", 404, "PAYMENT_METHOD_NOT_FOUND")
        }
        return mean_of_payment
    }

    #getRefModel(mean_of_payment){
        const { value } = (mean_of_payment || {})
        const User = require('../../../../database/models/Users')
        switch (value) {
            case "cash":
                return User.modelName
            case "consignment":
                return "Bank"
            default:
                return ""
        }
    }

    async #getPaymentChanel(value, payment_channel_id){
        if (value !== "consignment") {
            throw new this.#HttpError(
                "Canal de pago no válido para este medio de pago.", 
                400, 
                "INVALID_PAYMENT_CHANNEL"
            )
        }
        
        const payment_channel_oid = this.#Validation.oid(payment_channel_id, "El identificador del canal de pago no es válido.")
        const payment_channel = await this.#model_bank.findOne({
                    _id: payment_channel_oid,
                    isArchived: false,
                })
                .select({ name: 1 })
                .lean()
        
        if (!payment_channel?._id) {
            throw new this.#HttpError(
                "No se encontró un canal de pago válido.", 
                404, 
                "PAYMENT_CHANNEL_NOT_FOUND"
            )
        }
        return payment_channel
    }

}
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
            console.log("🚀 ~ RegisterPayment ~ exec ~ payment_channel:", payment_channel)

            if( (this.#Validation.isNumber(amount) === false) || (amount <= 0) ) throw new this.#HttpError("El monto a pagar debe ser un valor numérico positivo.", 400, "BAD_VALUE") // Valida que el monto sea numérico

            const invoice = await this.#getInvoice({ invoice_id, company_id }) // Obtiene los datos de la factura
            const { balance=0, invoice_payments=[] } = (invoice || {}) // obtiene el saldo actual de la factura

            const mean_of_payment = await this.#getMeanOfPayment(means_of_payment) // Obtiene el medio de pago que se va a utilizar
            const { value } = (mean_of_payment || {})

            let payment_received = (amount || 0)

            if( (amount > balance) && (value !== "cash") ) { // valida que el monto a pagar no sea mayor al saldo pendiente si el medio de pago es diferente a efectivo
                throw new this.#HttpError("El monto a pagar es mayor al saldo de la factura.", 400, "BAD_VALUE")
            }else{
                amount = (amount > balance) ? balance : amount
            }

            const new_balance = (balance-amount) // calcula el nuevo saldo

            if( (new_balance < 0) ) throw new this.#HttpError("El monto a pagar es mayor al saldo de la factura.", 400, "BAD_VALUE") // Valida que el nuevo balance no sea negativo.

            const registered_by = this.#registerBy(user) // Formatea y obtiene la información del usuario que realiza el pago

            const currentPaymentChanel = (value === "cash") ? registered_by : await this.#getPaymentChanel(value, payment_channel)

            const payment = await this.#insertPayment({
                invoice_id,
                company: company_id,
                means_of_payment: mean_of_payment,
                ref_model: this.#getRefModel(mean_of_payment),
                amount,
                registered_by,
                payment_channel: currentPaymentChanel,
                payment_received,
            })

            invoice_payments.push(payment._id) // añade el nuevo identificador del pago registrado.
            // invoice.balance = new_balance // actualiza el nuevo saldo

            await invoice.save({ session: this.session })

            await new this.#Movements({ session: this.session }).newMovement({
                target: currentPaymentChanel._id,
                movement_type: "sale_payment",
                amount,
                user,
                company_id,
                source: invoice._id,
            })

            await this.commitTransaction()
            return payment
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }

    async #insertPayment(payload){
        let payment = await this.#model_invoicePayments.create([payload], { session: this.session })
        payment = payment[0]

        this.#Validation.oid((payment?._id), "No se pudo registrar el pago.")

        return payment
    }

    async #getInvoice({ invoice_id, company_id }){
        const invoice_oid = this.#Validation.oid(invoice_id, "El identificador de la factura no tiene un formato valido.")
        const company_oid = this.#Validation.oid(company_id, "El identificador del negocio no tiene un formato valido.")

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
            select: { amount: 1 }
        })
        .select({ balance: 1, total: 1, invoice_payments: 1, })
        .session(this.session)

        this.#Validation.oid((invoice?._id), "No se encontró la factura.")

        return invoice
    }

    #registerBy(user=null){
        const user_id = this.#Validation.oid(user?._id, "El identificador del usuario no tiene un formato valido.")
        return {
            _id: user_id,
            name: user?.['full_name'],
        }
    }

    async #getMeanOfPayment(means_of_payment_id){ // validar y obtener medio de pago
        const means_of_payment_oid = this.#Validation.oid(means_of_payment_id, "El identificador del medio de pago no tiene un formato valido.")
        const mean_of_payment = await this.#model_typePaymentsMode.findOne({ _id: means_of_payment_oid }).lean()
        this.#Validation.oid((mean_of_payment?._id), "El medio de pago no existe.")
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
        let payment_channel = null
        const payment_channel_oid = this.#Validation.oid(payment_channel_id, "El identificador del canal de pago no es valido.")
        if((value === "consignment")){
            payment_channel = await this.#model_bank.findOne({
                    _id: payment_channel_oid,
                    isArchived: false,
                })
                .select({ name: 1 })
                .lean()
        }
        this.#Validation.oid(payment_channel?._id, "No se encontró un canal de pago valido.")
        return payment_channel
    }

}
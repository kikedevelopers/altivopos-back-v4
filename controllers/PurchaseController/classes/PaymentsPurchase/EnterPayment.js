module.exports = class EnterPayment {

    constructor({ session=undefined, purchase_id="", company_id="" }) {
        this.model_purchase_payments = require('../../../../database/models/PurchasePayments');
        this.model_purchase = require('../../../../database/models/Purchases');
        this.HttpError = require('../../../../classes/HttpError');

        this.session = session

        this.company_id = company_id;
        this.purchase_id = purchase_id;
    }

    async exec({ company_id="", purchase_id="", payments=[], user=null }){
        try {
            // Verificar si hay pagos
            if (!payments || payments.length === 0) {
                return [];
            }
            
            // Agregar purchase_id, company y registeredBy a cada pago
            payments = payments.map((payment) => ({
                ...payment,
                purchase_id,
                ref_model: "Purchase",
                company: company_id,
                registered_by: {
                    _id: user?._id,
                    name: user?.full_name
                }
            }));
            
            const ValidatePayment = require('./ValidatePayment')
            const validatePayment = new ValidatePayment()
            payments = validatePayment.validate(payments)

            this.company_id = company_id;
            this.purchase_id = purchase_id;
            await this.#registerPayments(payments)

            return await this.#getResp()
        } catch (error) {
            throw error
        }
    }

    defPurchasePaymentMethod({ createdAt, balance, method_payment }, config){
        const dayjs = require('dayjs')
        const { autoAssign=false } = (config || {})
        let def_method_payment = ""
        if( dayjs(createdAt).isValid() === false ) throw new this.HttpError("La fecha de la compra es inválida.", 400)
        const itsToday = dayjs(createdAt).format("DD-MM-YYYY") === dayjs().format("DD-MM-YYYY")

        // Si ya tiene un método de pago definido como crédito, lo mantenemos siempre
        if (method_payment === "credit") {
            def_method_payment = "credit"; // Una vez que es crédito, siempre se mantiene así
        }
        // Para compras nuevas o que no son a crédito, definimos el método según el balance
        else {
            if (balance <= 0) {
                def_method_payment = "cash"; // Si no tiene un saldo pendiente es contado (cash)
            } else {
                def_method_payment = "credit"; // Si tiene un saldo pendiente es crédito (credit)
            }
        }

        if( autoAssign === true ) {
            (async () => {
                try {
                    await this.model_purchase.updateOne({ _id: this.purchase_id, company: this.company_id }, { $set: { method_payment: def_method_payment } }, { session: this.session })
                }catch(error){
                    throw error
                }
            })()
        }

        return def_method_payment
    }

    async #registerPayments(payments=[]){
        try {
            const { current_balance=0, balance=0, purchase_payments=[], purchase } = await this.#getCurrentPurchasePayments()
            const total_inserted_payments = payments.reduce((total, payment) => (total+(payment?.amount??0)), 0)

            if( total_inserted_payments <= 0 ) throw new this.HttpError("El monto del pago debe ser mayor a 0.", 400)

            if( total_inserted_payments > current_balance ) throw new this.HttpError("El monto del pago es mayor al saldo pendiente.", 400)
            const new_balance = (current_balance - total_inserted_payments)
            if( new_balance < 0 ) throw new this.HttpError("El monto del pago es mayor al saldo pendiente.", 400)

            const inserted_payments = await this.model_purchase_payments.insertMany(payments, { session: this.session })

            const new_payments_array = (purchase_payments.map(({ _id }) => _id)).concat(inserted_payments.map(({ _id }) => _id))

            const method_payment = this.defPurchasePaymentMethod({ createdAt: purchase?.createdAt, balance: new_balance, method_payment: purchase?.method_payment })
            if( !["cash", "credit", "consignment", "advance"].includes(method_payment) ) throw new this.HttpError("La forma de pago no se pudo definir correctamente.", 400)

            await this.model_purchase.updateOne({ _id: this.purchase_id, company: this.company_id },
                { $set: {
                    purchase_payments: new_payments_array,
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

    async #getCurrentPurchasePayments(){
        try {
            const purchase = await this.model_purchase.findOne({ _id: this.purchase_id, company: this.company_id })
                .session(this.session)
                .select({ purchase_payments: 1, isArchived: 1, total: 1, method_payment: 1, createdAt: 1, totals: 1, freight_information: 1, balance: 1 })
                .populate({
                    path: 'purchase_payments',
                    match: { isArchived: false },
                    select: { amount: 1 },
                })
                .lean()

            if( Boolean(purchase) === false ) throw new this.HttpError("No se encontró una compra con los identificadores proporcionados.", 400)

            if( Boolean(purchase?.isArchived) === true ) throw new this.HttpError("La compra se encuentra archivada, no es posible ingresar pagos.", 400)

            const { purchase_payments=[], ...rest } = (purchase || {})

            const total_payments = purchase_payments.reduce((total, payment) => (total+(payment?.amount??0)), 0)
            
            // Obtener el total de la compra sin incluir el flete
            const freight_amount = rest?.freight_information?.freight || 0;
            const total_purchase = (rest?.total??0)
            
            // El balance siempre debe calcularse dinámicamente sin considerar el flete
            const balance = (total_purchase - total_payments);
            
            // Para pagos iniciales durante la creación de una compra, permitimos que el pago sea igual al total
            const current_balance = rest.purchase_payments?.length === 0 ? total_purchase : balance;

            return {
                purchase: rest,
                purchase_payments,
                total_payments,
                total_purchase,
                current_balance,  // Usamos current_balance para la validación de pagos
                balance          // Mantenemos el balance calculado para actualizar la compra
            }
        } catch (error) {
            throw error
        }
    }

    async #getResp(){
        try {
            const resp = await this.model_purchase.findOne({ _id: this.purchase_id, company: this.company_id })
                .session(this.session)
                .select({ updatedAt: 0, company: 0 })
                .populate({
                    path: 'purchase_payments',
                    select: { amount: 1, means_of_payment: 1, payment_channel: 1, registered_by: 1, isArchived: 1 },
                })
                .populate({
                    path: 'purchase_lines',
                    select: { updatedAt: 0, createdAt: 0, company: 0, invoice_id: 0 },
                })
                .lean()

            return resp
        } catch (error) {
            throw error
        }
    }

}
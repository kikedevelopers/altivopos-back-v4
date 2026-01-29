module.exports = class AddRemissionPayment {
    constructor(props) {
        const { use_redis = false, REDIS_KEY_ORDER_DATA = "" } = (props || {})
        this.use_redis = use_redis
        this.REDIS_KEY_ORDER_DATA = REDIS_KEY_ORDER_DATA
    }

    #mongoose = require('mongoose')
    #redis = require('../../../../classes/Redis')
    #model_invoice = require('../../../../database/models/Invoices')
    #model_invoice_payments = require('../../../../database/models/InvoicePayments')
    #model_type_payments_mode = require('../../../../database/models/TypePaymentsMode')
    #Validation = require('../../../../classes/Validation')
    #Movements = require("../../../FinancialManagementController/classes/Movements")

    #REDIS_KEY_PAYMENT_ID = ""
    #REDIS_KEY_CURRENT_BALANCE = ""

    async exec(payload) {
        try {
            const { invoice_id, company_id, amount = 0, means_of_payment, user, payment_channel, returned = 0 } = (payload || {})

            if ((amount <= 0)) throw new Error("El monto del pago no puede ser menor o igual a 0")

            const invoice_oid = this.#Validation.oid(invoice_id, "El identificador de la remisión es requerido.")
            const company_oid = this.#Validation.oid(company_id, "El identificador de la compañía es requerido.")
            let remission = await this.#getRemission({ invoice_id: invoice_oid, company_id: company_oid })

            if ((remission === null)) throw new Error("Remission not found")

            const { total, tip = 0, balance, invoice_payments, returned: previous_returned = 0 } = (remission || {})

            //if ((balance <= 0)) throw new Error("La remisión ya está pagada")

            this.#REDIS_KEY_CURRENT_BALANCE = `REDIS_KEY_CURRENT_BALANCE:${invoice_oid}`
            await this.#redis.set(this.#REDIS_KEY_CURRENT_BALANCE, balance, 60) // 1 minute

            const current_payments = Number(await this.#calculateCurrentPayments(invoice_payments))
            const mean_of_payment = await this.#getMeanOfPayment(means_of_payment)

            const safe_amount = Number(amount)
            const safe_total = Number(total)
            const safe_tip = Number(tip)
            const total_with_tip = safe_total + safe_tip

            const total_payments = (current_payments + safe_amount)
            if (mean_of_payment === null) throw new Error("Medio de pago no encontrado")

            if (mean_of_payment.value !== "cash") {
                if ((total_payments > total_with_tip)) throw new Error("El monto total de los pagos no puede superar el total de la remisión")
            }

            // Calcular saldos con base en pagos actuales para evitar inconsistencias por snapshots
            const remaining_before = Math.max(0, total_with_tip - current_payments)
            // Calcular el nuevo balance primero
            let new_balance = Math.max(0, total_with_tip - total_payments)
            console.log("🚀 ~ file: AddRemissionPayment.js:52 ~ new_balance:", new_balance)

            // Inicializar el vuelto como 0 por defecto
            let actual_returned = 0

            // Solo calcular el vuelto cuando el pago es en efectivo y es MAYOR que el saldo pendiente ANTES del pago
            // No cuando es igual al saldo pendiente
            if (mean_of_payment.value === "cash" && safe_amount > remaining_before) {
                // El vuelto es la diferencia entre el monto pagado y el saldo pendiente
                actual_returned = safe_amount - remaining_before
                console.log("🚀 ~ file: AddRemissionPayment.js ~ Vuelto calculado:", actual_returned)

                // Para pagos en efectivo, el balance siempre será 0 cuando se paga completo o más
                new_balance = 0
            }

            const registered_by = {
                _id: user._id,
                name: `${(user?.name || "")} ${(user?.last_name || "")}`.trim()
            }
            const payment_channel_data = await this.#getPaymentChannel(mean_of_payment, (payment_channel || user?._id))

            const payment = await this.#createPayment({
                invoice_id: invoice_oid,
                company: company_oid,
                amount,
                payment_received: amount,
                means_of_payment: mean_of_payment,
                registered_by,
                ...payment_channel_data
            })

            const invoice_update = await this.#model_invoice.updateOne({
                _id: invoice_oid
            }, {
                $set: {
                    balance: new_balance,
                    returned: Math.max(0, (previous_returned || 0) + actual_returned)
                },
                $push: { invoice_payments: (payment?._id) }
            })

            if ((invoice_update.modifiedCount === 0)) throw new Error("Error al actualizar la remisión")

            // Actualizar el balance del cliente si la remisión es a crédito y tiene cliente
            if (remission.credit_info?.is_credit === true && remission.customer) {
                const CustomerModel = require('../../../../database/models/Customer')
                // El monto efectivo del pago (sin contar el vuelto)
                const effective_payment = (mean_of_payment.value === "cash" && amount > remaining_before) 
                    ? remaining_before 
                    : amount
                
                // Reducir el balance del cliente por el monto del pago
                await CustomerModel.updateOne(
                    { _id: remission.customer },
                    { $inc: { balance: -effective_payment } }
                )
                console.log(`Balance del cliente ${remission.customer} reducido en ${effective_payment}`)
                
                // Invalidar caché de clientes para que el frontend obtenga datos actualizados
                await this.#redis.delete(`${company_oid}:pos_customers`)
            }

            remission.invoice_payments.push(payment)
            remission.balance = new_balance

            await this.#redis.set(this.REDIS_KEY_ORDER_DATA, remission, 300) // 5 minutes



            // Registrar movimiento
            // Si el pago es en efectivo y mayor al saldo pendiente antes del pago, registrar solo el saldo pendiente
            const movement_amount = (mean_of_payment.value === "cash" && amount > remaining_before) ? remaining_before : amount;

            await new this.#Movements({ session: this.session }).newMovement({
                target: payment_channel_data?.payment_channel?._id,
                movement_type: "sale_payment",
                amount: movement_amount,
                user,
                company_id: company_oid,
                source: invoice_oid,
            })
            return remission
        } catch (error) {
            const payment_id = await this.#redis.get(this.#REDIS_KEY_PAYMENT_ID)
            if ((payment_id !== null)) {
                if (this.#mongoose.Types.ObjectId.isValid(payment_id)) {
                    await this.#model_invoice_payments.findByIdAndDelete(payment_id)
                    const current_balance = await this.#redis.get(this.#REDIS_KEY_CURRENT_BALANCE)
                    await this.#model_invoice.updateOne({ _id: payload.invoice_id }, {
                        $pull: {
                            invoice_payments: {
                                $in: [payment_id]
                            }
                        },
                        ...(((current_balance !== null) && (current_balance >= 0)) ? { $set: { balance: current_balance } } : {})
                    })
                }
            }
            throw error
        } finally {
            await this.#redis.delete(this.#REDIS_KEY_PAYMENT_ID)
            await this.#redis.delete(this.#REDIS_KEY_CURRENT_BALANCE)
        }
    }

    async #createPayment(payload) {
        const payment = await this.#model_invoice_payments.create(payload)

        if ((payment === undefined) || (payment === null)) throw new Error("Error al crear el pago")

        this.#REDIS_KEY_PAYMENT_ID = `${this.#REDIS_KEY_PAYMENT_ID}:${payment._id}`
        await this.#redis.set(this.#REDIS_KEY_PAYMENT_ID, payment._id, 60) // 1 minute
        return payment
    }

    async #getPaymentChannel(mean_of_payment, payment_channel_id = null) {
        const { value = "" } = (mean_of_payment || {})
        const REDIS_KEY_PAYMENT_CHANNEL = `REDIS_KEY_PAYMENT_CHANNEL:${value}:${payment_channel_id}`
        const redis_payment_channel = await this.#redis.get(REDIS_KEY_PAYMENT_CHANNEL)

        if ((redis_payment_channel !== null)) {
            return redis_payment_channel
        }

        const models = {
            "cash": require('../../../../database/models/Users'),
            "consignment": require('../../../../database/models/Bank')
        }

        let payment_channel_model = models[value]
        let payment_channel_data = null

        if ((payment_channel_model === undefined) || (payment_channel_model === null)) throw new Error("Modelo del medio de pago no disponible")

        // Primero intentamos buscar en el modelo principal (Users para cash)
        try {
            payment_channel_data = await payment_channel_model.findById(payment_channel_id).lean()
        } catch (error) {
            console.error("Error al buscar en modelo principal:", error.message)
        }

        // Si no se encuentra en el modelo principal y es un pago en efectivo, intentamos en Employees
        if (!payment_channel_data && value === "cash") {
            try {
                const EmployeesModel = require('../../../../database/models/Employees')
                payment_channel_data = await EmployeesModel.findById(payment_channel_id).lean()

                if (payment_channel_data) {
                    // Ahora podemos usar Employees como ref_model ya que está en los enums
                    payment_channel_model = EmployeesModel
                }
            } catch (empError) {
                console.error("Error al buscar en Employees:", empError.message)
            }
        }

        // Si no se encuentra el usuario en ningún modelo, lanzar error
        if ((payment_channel_data === undefined) || (payment_channel_data === null)) {
            throw new Error("Medio de pago no encontrado")
        }

        const result = {
            payment_channel: {
                _id: payment_channel_data._id,
                name: `${(payment_channel_data?.name || "")} ${(payment_channel_data?.last_name || "")}`.trim()
            },
            ref_model: payment_channel_model.modelName
        }

        await this.#redis.set(REDIS_KEY_PAYMENT_CHANNEL, result, 600) // 10 minutes
        console.timeEnd("Get payment channel")
        return result
    }

    async #getRemission({ invoice_id, company_id }) {
        console.time("Find remission")
        const REDIS_ORDER_KEY = this.REDIS_KEY_ORDER_DATA

        if ((this.use_redis === true)) {
            if ((REDIS_ORDER_KEY.trim() === "")) throw new Error("REDIS_KEY_ORDER_DATA is required")
            const redis_remission = await this.#redis.get(REDIS_ORDER_KEY)
            if ((redis_remission === null)) throw new Error("Remission not found in redis")
            console.timeEnd("Find remission")
            return redis_remission
        }

        const remission = await this.#model_invoice.findOne({
            _id: invoice_id,
            company: company_id,
            invoice_type: "remission",
            isArchived: false
        })
            .select("customer invoice_type total tip balance invoice_payments credit_info isArchived createdAt remission_number")
            .populate({
                path: 'invoice_payments',
                match: { isArchived: false },
                select: { amount: 1, isArchived: 1 },
            })
            .lean()
        console.timeEnd("Find remission")

        return remission
    }

    async #getMeanOfPayment(means_of_payment_id) {
        console.time("Get mean of payment")
        const means_of_payment_oid = this.#Validation.oid(means_of_payment_id, "El identificador de la forma de pago es requerido.")
        const REDIS_KEY_MEANS_OF_PAYMENT = `REDIS_KEY_MEANS_OF_PAYMENT:${means_of_payment_oid}`
        const redis_means_of_payment = await this.#redis.get(REDIS_KEY_MEANS_OF_PAYMENT)

        if (redis_means_of_payment !== null) {
            console.timeEnd("Get mean of payment")
            return redis_means_of_payment
        }

        const means_of_payment = await this.#model_type_payments_mode.findOne({
            _id: means_of_payment_oid,
            status: true
        })
            .select("name value")
            .lean()

        await this.#redis.set(REDIS_KEY_MEANS_OF_PAYMENT, means_of_payment, 600) // 10 minutes
        console.timeEnd("Get mean of payment")
        return means_of_payment
    }

    async #calculateCurrentPayments(invoice_payments = []) {
        return invoice_payments.reduce((acc, payment) => {
            const is_valid_payment = [
                (payment.isArchived === false),
                (payment.amount > 0),
            ].every((value) => (value === true))
            const group_amount = (is_valid_payment ? payment.amount : 0)
            return (acc + group_amount)
        }, 0)
    }
}

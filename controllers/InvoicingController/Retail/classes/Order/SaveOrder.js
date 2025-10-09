const MongoSession = require("../../../../../classes/MongoSession");


module.exports = class SaveOrder extends MongoSession {
    constructor({ session }){
        super(session)
    }

    #OrderValidate = require("./OrderValidate")
    #Consecutive = require("../../../../../classes/Consecutive");
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId
    #registerUserAction = require('../../../../../utils/registerUserAction');

    #order_id = null
    #company_id = null

    async exec(payload){
        await this.startTransaction()
        try {
            const isUpdate = Boolean(payload?.order_id)

            // Solo asignar consecutivo cuando es creación
            if (!isUpdate) {
                const consecutive = new this.#Consecutive({
                    mongoose_model: this.#model_invoice,
                    consecutive_field: "order_number",
                })
                payload.order_number = await consecutive.assign(payload.company_id); // asignar numero consecutivo
            }

            const data = await this.#OrderValidate.exec(payload) // validar pedido
            let { invoice_lines, ...invoice_data } = (data || {})

            if (isUpdate) {
                // Modo actualización: usar order_id y company_id del payload
                this.#order_id = payload.order_id
                this.#company_id = payload.company_id

                // Asegurar que la orden existe y pertenece a la compañía
                const exist = await this.#model_invoice.findOne({ _id: this.#order_id, company: this.#company_id }).session(this.session)
                if (!exist) {
                    throw new this.#HttpError("El pedido no existe o no pertenece al negocio.", 404, 'NOT_FOUND')
                }

                // No modificar order_number ni campos inmutables
                delete invoice_data.order_number

                // Actualizar datos de la factura
                await this.#model_invoice.updateOne({ _id: this.#order_id, company: this.#company_id }, { $set: { ...invoice_data } }, { session: this.session })

                // Eliminar líneas anteriores y guardar las nuevas
                await this.#model_invoice_lines.deleteMany({ invoice_id: this.#order_id, company: this.#company_id }).session(this.session)
                await this.#saveInvoiceLines(invoice_lines)

            } else {
                // Modo creación original
                await this.#saveInvoiceData(invoice_data) // Registrar información de la factura
                await this.#saveInvoiceLines(invoice_lines) // Registrar productos de la factura
            }

            // Consultar la orden con las líneas pobladas dentro de la misma sesión
            const populated_order = await this.#model_invoice
                .findOne({ _id: this.#order_id, company: this.#company_id })
                .populate('invoice_lines')
                .session(this.session)

             // Registrar acción
             await this.#registerUserAction({
                company_id: (invoice_data.company_id || this.#company_id),
                user_id: invoice_data.created_by._id,
                action_type: isUpdate ? 'update_order_retail' : 'create_order_retail',
                action_details: {
                    order_id: this.#order_id,
                    total: invoice_data.total
                }
            });

            await this.commitTransaction()
            return populated_order
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }

    async #saveInvoiceData(invoice_data){
        let order = await this.#model_invoice.create([invoice_data], { session: this.session })
        order = order[0]
        if( this.#isValidObjectId((order?._id)) === false){
            throw new this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
        }
        this.#order_id = order._id
        this.#company_id = order.company
        return order
    }

    async #saveInvoiceLines(invoice_lines){
        if( this.#isValidObjectId(this.#company_id) === false ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if( this.#isValidObjectId(this.#order_id) === false ) throw new this.#HttpError("El identificador del pedido es requerido.", 400, 'VALIDATION_ERROR')

        invoice_lines = invoice_lines.map((line) => ({
            ...line,
            company: this.#company_id,
            invoice_id: this.#order_id,
        }))

        const lines = await this.#model_invoice_lines.create(invoice_lines, { session: this.session, ordered: true })

        if( lines.length !== invoice_lines.length ){
            throw new this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
        }

        const lines_id = lines.map((line) => line._id)
        await this.#model_invoice.updateOne({
            _id: this.#order_id,
            company: this.#company_id,
        }, {
            $set: {
                invoice_lines: lines_id
            }
        }, { session: this.session })

        // Retornar las líneas creadas por si se necesitan en el flujo
        return lines
    }
}
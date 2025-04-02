const MongoSession = require("../../../../../classes/MongoSession")
const Validation = require("../../../../../classes/Validation")

module.exports = class CloseOrder extends MongoSession {
    constructor({ session, enable_session_usage=true }){
        super(session, enable_session_usage)
    }

    #model_invoice = require('../../../../../database/models/Invoices')
    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #Consecutive = require("../../../../../classes/Consecutive")

    async exec({ order_id, company_id }) {
        await this.startTransaction()
        try {
            const order_oid = Validation.oid(order_id, "El identificador del pedido es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")

            const order = await this.#model_invoice.findOne({ _id: order_oid, company: company_oid, invoice_type: "order", isArchived: false })
                .session(this.session)

            if( (this.#isValidObjectId(order?._id) === false) ) throw new this.#HttpError("Pedido no encontrado.", 400, 'VALIDATION_ERROR')

            const consecutive = new this.#Consecutive({
                mongoose_model: this.#model_invoice,
                consecutive_field: "remission_number",
                extend_filter: {
                    invoice_type: "remission",
                }
            })

            order.remission_number = await consecutive.assign(order.company) // asigna nuevo numero de remisión
            order.invoice_type = "remission" // actualiza pedido a remisión

            await order.save({ session: this.session })

            await this.commitTransaction()

            return order
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }
}
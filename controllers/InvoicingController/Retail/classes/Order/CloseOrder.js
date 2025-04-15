const MongoSession = require("../../../../../classes/MongoSession")
const Validation = require("../../../../../classes/Validation")

module.exports = class CloseOrder extends MongoSession {
    #model_invoice = require('../../../../../database/models/Invoices')
    #mongoose = require('mongoose')
    #isValidObjectId = this.#mongoose.isValidObjectId
    #HttpError = require('../../../../../classes/HttpError')
    #Consecutive = require("../../../../../classes/Consecutive")

    constructor({ session, enable_session_usage=true }){
        super(session, enable_session_usage)
    }

    /**
     * Ejecuta el proceso de cierre de orden
     * @param {Object} params - Parámetros para cerrar la orden
     * @param {string} params.order_id - ID de la orden a cerrar
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Object>} - Orden transformada en remisión
     */
    async exec({ order_id, company_id }) {
        await this.startTransaction()
        try {
            // Validar IDs temprano para evitar operaciones innecesarias
            const order_oid = Validation.oid(order_id, "El identificador del pedido es requerido.")
            const company_oid = Validation.oid(company_id, "El identificador del negocio es requerido.")

            // Optimizar la consulta usando lean() inicialmente para reducir coste de memoria
            // y solo convertir a documento si es necesario
            const orderQuery = await this.#model_invoice.findOne({
                _id: order_oid,
                company: company_oid,
                invoice_type: "order",
                isArchived: false
            })
            .select({ _id: 1, company: 1 }) // Consulta preliminar ligera
            .lean()
            .session(this.session)

            // Verificar existencia de la orden antes de continuar
            if (!orderQuery || !this.#isValidObjectId(orderQuery._id)) {
                throw new this.#HttpError("Pedido no encontrado.", 404, 'ORDER_NOT_FOUND')
            }
            
            // Obtener el documento completo solo después de validar
            const order = await this.#model_invoice.findById(orderQuery._id)
                .session(this.session)

            // Configurar número consecutivo de remisión usando una instancia reutilizable
            const consecutive = new this.#Consecutive({
                mongoose_model: this.#model_invoice,
                consecutive_field: "remission_number",
                extend_filter: {
                    invoice_type: "remission",
                }
            })

            // Asignar número de remisión y actualizar tipo en una sola operación
            order.remission_number = await consecutive.assign(order.company)
            order.invoice_type = "remission"
            
            // Calcular saldo pendiente basado en el total y pagos existentes
            if (!order.balance || order.balance === 0) {
                order.balance = order.total
            }
            
            // Guardar cambios en la base de datos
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
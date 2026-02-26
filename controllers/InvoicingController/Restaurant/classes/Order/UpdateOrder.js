module.exports = class UpdateOrder {
    constructor() { }

    #OrderValidate = require("./OrderValidate")
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId

    async exec(payload) {
        try {
            if (!payload.order_id || !this.#isValidObjectId(payload.order_id)) {
                throw new this.#HttpError("El identificador de la orden es inválido o no fue proporcionado.", 400, 'VALIDATION_ERROR')
            }

            // Verificar que la orden exista y sea de tipo 'order'
            const existingOrder = await this.#model_invoice.findOne({
                _id: payload.order_id,
                invoice_type: 'order'
            })

            if (!existingOrder) {
                throw new this.#HttpError("La orden no existe o no es de tipo 'order'.", 404, 'NOT_FOUND_ERROR')
            }

            // Mantener el número de orden original y el tipo de factura
            payload.order_number = existingOrder.order_number
            payload.invoice_type = 'order'

            // Asegurarse de que company_id esté presente
            if (!payload.company_id) {
                payload.company_id = existingOrder.company
            }

            // Validar los datos de la orden con configuración especial para actualización
            const customConfig = {
                // Omitir la validación de refine que verifica si el número de orden ya existe
                omit: ['refine']
            };
            // Validar los datos de la orden
            const data = await this.#OrderValidate.exec(payload, customConfig)
            let { invoice_lines, ...invoice_data } = (data || {})
            const current_user = invoice_data?.created_by || null

            // created_by debe permanecer inmutable en la orden
            delete invoice_data.created_by
            if (current_user?._id) {
                invoice_data.edit_by = {
                    _id: current_user._id,
                    name: current_user.name,
                    edited_at: new Date(),
                }
            }

            console.time("Update invoice")
            // Actualizar la información de la factura (subtotal, total, etc.)
            let updated_order = await this.#updateInvoiceData(invoice_data, payload.order_id)
            console.timeEnd("Update invoice")

            if (updated_order) {
                console.time("Update invoice lines")

                // Eliminar las líneas existentes
                await this.#model_invoice_lines.deleteMany({ invoice_id: updated_order._id })

                // Crear las nuevas líneas
                const lines_collection = await this.#saveInvoiceLines(invoice_lines, updated_order._id, updated_order.company)

                // Actualizar la referencia a las líneas
                updated_order.invoice_lines = lines_collection
                await updated_order.save()

                // Poblar las líneas para la respuesta
                updated_order = await this.#model_invoice.findById(updated_order._id)
                    .populate({
                        path: 'invoice_lines',
                        select: "item_id name cost total subtotal profit margin invoiced_quantity observation item_totals pos_config recipe"
                    })
                    .populate({
                        path: 'table',
                        select: "name _id"
                    })

                console.timeEnd("Update invoice lines")
            }

            return updated_order
        } catch (error) {
            throw error
        }
    }

    async #updateInvoiceData(invoice_data, order_id) {
        // Actualizar la orden existente
        const updated_order = await this.#model_invoice.findByIdAndUpdate(
            order_id,
            { $set: invoice_data },
            { new: true, runValidators: true }
        )

        if (!updated_order) {
            throw new this.#HttpError("La orden no pudo ser actualizada.", 400, 'UPDATE_ERROR')
        }

        return updated_order
    }

    async #saveInvoiceLines(invoice_lines, order_id, company_id) {
        try {
            if (this.#isValidObjectId(company_id) === false) {
                throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
            }
            if (this.#isValidObjectId(order_id) === false) {
                throw new this.#HttpError("El identificador del pedido es requerido.", 400, 'VALIDATION_ERROR')
            }

            // Procesar las líneas de factura
            invoice_lines = invoice_lines.map((line) => {
                // Asegurarse de que recipe sea un array
                if (!line.recipe) line.recipe = [];

                return {
                    ...line,
                    company: company_id,
                    invoice_id: order_id,
                }
            })

            // Insertar las nuevas líneas
            const lines = await this.#model_invoice_lines.insertMany(invoice_lines)

            if (lines.length !== invoice_lines.length) {
                throw new this.#HttpError("Las líneas de la orden no pudieron ser actualizadas.", 400, 'UPDATE_ERROR')
            }

            // Retornar los IDs de las líneas
            const lines_id = lines.map((line) => line._id)
            return lines_id
        } catch (error) {
            throw error
        }
    }
}
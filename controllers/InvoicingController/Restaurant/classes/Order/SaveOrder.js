module.exports = class SaveOrder {
    constructor() { }

    #OrderValidate = require("./OrderValidate")
    #Consecutive = require("../../../../../classes/Consecutive");
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId
    #redis = require('../../../../../classes/Redis')
    #registerUserAction = require('../../../../../utils/registerUserAction')
    #REDIS_CONSECUTIVE_KEY = `order_consecutive`

    async exec(payload) {
        try {
            const consecutive = await this.#assignConsecutive(payload.company_id)
            payload.order_number = consecutive; // asignar numero consecutivo.)

            const data = await this.#OrderValidate.exec(payload) // validar pedido.
            let { invoice_lines, ...invoice_data } = (data || {})

            let new_order = await this.#saveInvoiceData(invoice_data) // Registrar información de la factura.

            // Registrar acción
            await this.#registerUserAction({
                company_id: payload.company_id,
                user_id: payload.user._id,
                action_type: 'create_order_restaurant',
                action_details: {
                    order_id: new_order._id,
                    total: invoice_data.total
                }
            });

            if (new_order) {
                const lines_collection = await this.#saveInvoiceLines(invoice_lines, new_order._id, new_order.company) // Registrar productos de la factura.
                new_order.invoice_lines = lines_collection
                await new_order.save()

                await new_order.populate([
                    {
                        path: 'invoice_lines',
                        select: 'item_id name cost total subtotal profit margin invoiced_quantity observation item_totals pos_config recipe',
                    },
                    {
                        path: 'table',
                        select: 'name _id',
                    },
                    {
                        path: 'company',
                        select: 'name _id',
                    }
                ])
            }

            return new_order
        } catch (error) {
            this.#redis.delete(`${this.#REDIS_CONSECUTIVE_KEY}:${payload.company_id}`)
            throw error
        }
    }

    async #saveInvoiceData(invoice_data) {
        let order = await this.#model_invoice.create(invoice_data)
        if (this.#isValidObjectId((order?._id)) === false) {
            throw this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
        }
        return order
    }

    async #saveInvoiceLines(invoice_lines, order_id, company_id) {
        try {
            if (this.#isValidObjectId(company_id) === false) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
            if (this.#isValidObjectId(order_id) === false) throw new this.#HttpError("El identificador del pedido es requerido.", 400, 'VALIDATION_ERROR')

            invoice_lines = invoice_lines.map((line) => {
                // Asegurarse de que recipe exista y tenga la estructura correcta
                if (!line.recipe) line.recipe = [];

                // Asegurarse de que cada elemento de recipe tenga la propiedad items
                if (line.recipe && Array.isArray(line.recipe)) {
                    line.recipe = line.recipe.map(recipeItem => {
                        // Si no tiene items o no es un array, inicializarlo como array vacío
                        if (!recipeItem.items || !Array.isArray(recipeItem.items)) {
                            recipeItem.items = [];
                        }
                        return recipeItem;
                    });
                }

                return {
                    ...line,
                    company: company_id,
                    invoice_id: order_id,
                }
            })

            const lines = await this.#model_invoice_lines.insertMany(invoice_lines)

            if (lines.length !== invoice_lines.length) {
                throw new this.#HttpError("El pedido no pudo ser creado.", 400, 'VALIDATION_ERROR')
            }

            const lines_id = lines.map((line) => line._id)

            return lines_id
        } catch (error) {
            await this.#model_invoice.findByIdAndDelete(order_id) // Eliminar la factura si ocurre un error.
            throw error
        }
    }

    async #assignConsecutive(company_id) {
        const REDIS_CONSECUTIVE_KEY = `${this.#REDIS_CONSECUTIVE_KEY}:${company_id}`

        const redis_consecutive = await this.#redis.get(REDIS_CONSECUTIVE_KEY)
        if (redis_consecutive) {
            await this.#redis.set(REDIS_CONSECUTIVE_KEY, (redis_consecutive + 1), 600)
            return redis_consecutive
        }

        const new_consecutive = new this.#Consecutive({
            mongoose_model: this.#model_invoice,
            consecutive_field: "order_number",
        })

        const consecutive = await new_consecutive.assign(company_id)
        await this.#redis.set(REDIS_CONSECUTIVE_KEY, (consecutive + 1), 600) // 10 minutos en caché
        return consecutive
    }
}
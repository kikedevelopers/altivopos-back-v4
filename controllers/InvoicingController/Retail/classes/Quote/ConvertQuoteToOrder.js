const MongoSession = require("../../../../../classes/MongoSession");

module.exports = class ConvertQuoteToOrder extends MongoSession {
    constructor({ session }){
        super(session)
    }

    #Consecutive = require("../../../../../classes/Consecutive");
    #model_invoice = require('../../../../../database/models/Invoices')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId
    #registerUserAction = require('../../../../../utils/registerUserAction');

    async exec(payload){
        await this.startTransaction()
        try {
            const { quote_id, company_id, user } = (payload || {})

            if (this.#isValidObjectId(company_id) === false) {
                throw new this.#HttpError('El identificador del negocio es requerido.', 400, 'VALIDATION_ERROR')
            }
            if (this.#isValidObjectId(quote_id) === false) {
                throw new this.#HttpError('El identificador de la cotización es requerido.', 400, 'VALIDATION_ERROR')
            }
            if (this.#isValidObjectId(user?._id) === false) {
                throw new this.#HttpError('El identificador del usuario es requerido.', 400, 'VALIDATION_ERROR')
            }

            const quote = await this.#model_invoice
                .findOne({ _id: quote_id, company: company_id, invoice_type: 'quote', isArchived: false })
                .session(this.session)

            if (!quote?._id) {
                throw new this.#HttpError('La cotización no existe o ya fue convertida.', 404, 'NOT_FOUND')
            }

            const consecutive = new this.#Consecutive({
                mongoose_model: this.#model_invoice,
                consecutive_field: 'order_number',
            })

            const order_number = await consecutive.assign(company_id)

            await this.#model_invoice.updateOne(
                { _id: quote_id, company: company_id },
                {
                    $set: {
                        invoice_type: 'order',
                        order_number,
                    }
                },
                { session: this.session }
            )

            await this.#registerUserAction({
                company_id,
                user_id: user._id,
                action_type: 'convert_quote_to_order_retail',
                action_details: {
                    quote_id,
                    order_number
                }
            });

            const updated = await this.#model_invoice
                .findOne({ _id: quote_id, company: company_id })
                .populate('invoice_lines')
                .session(this.session)

            await this.commitTransaction()
            return updated

        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
    }
}

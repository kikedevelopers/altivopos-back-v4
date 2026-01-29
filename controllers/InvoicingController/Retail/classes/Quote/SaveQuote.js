const MongoSession = require("../../../../../classes/MongoSession");

module.exports = class SaveQuote extends MongoSession {
    constructor({ session }){
        super(session)
    }

    #QuoteValidate = require("./QuoteValidate")
    #Consecutive = require("../../../../../classes/Consecutive");
    #model_invoice = require('../../../../../database/models/Invoices')
    #model_invoice_lines = require('../../../../../database/models/InvoiceLines')
    #HttpError = require('../../../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId
    #registerUserAction = require('../../../../../utils/registerUserAction');

    #quote_id = null
    #company_id = null

    async exec(payload){
        await this.startTransaction()
        try {
            const isUpdate = Boolean(payload?.quote_id)

            if (!isUpdate) {
                const consecutive = new this.#Consecutive({
                    mongoose_model: this.#model_invoice,
                    consecutive_field: "quote_number",
                    // IMPORTANTE: quote_number es único por (company, quote_number) en el índice.
                    // Como al convertir una cotización a pedido/remisión el documento puede conservar quote_number,
                    // aquí debemos asignar el consecutivo considerando TODOS los documentos que tengan quote_number.
                    // Para no afectar order_number/remission_number, evitamos modificar Consecutive
                    // y simplemente no aplicamos extend_filter en este caso.
                    extend_filter: {}
                })
                payload.quote_number = await consecutive.assign(payload.company_id)
            }

            const data = await this.#QuoteValidate.exec(payload)
            let { invoice_lines, ...invoice_data } = (data || {})

            if (invoice_data?.quote_id !== undefined) {
                delete invoice_data.quote_id
            }

            if (isUpdate) {
                this.#quote_id = payload.quote_id
                this.#company_id = payload.company_id

                const exist = await this.#model_invoice
                    .findOne({ _id: this.#quote_id, company: this.#company_id, invoice_type: 'quote' })
                    .session(this.session)

                if (!exist?._id) {
                    throw new this.#HttpError("La cotización no existe o no pertenece al negocio.", 404, 'NOT_FOUND')
                }

                delete invoice_data.quote_number
                delete invoice_data.invoice_type

                if (invoice_data?.sale_context !== undefined) {
                    delete invoice_data.sale_context
                }

                await this.#model_invoice.updateOne(
                    { _id: this.#quote_id, company: this.#company_id },
                    { $set: { ...invoice_data } },
                    { session: this.session }
                )

                await this.#model_invoice_lines.deleteMany({ invoice_id: this.#quote_id, company: this.#company_id }).session(this.session)
                await this.#saveInvoiceLines(invoice_lines)

            } else {
                if (invoice_data?.sale_context !== undefined) {
                    delete invoice_data.sale_context
                }
                await this.#saveInvoiceData(invoice_data)
                await this.#saveInvoiceLines(invoice_lines)
            }

            const populated_quote = await this.#model_invoice
                .findOne({ _id: this.#quote_id, company: this.#company_id })
                .populate('invoice_lines')
                .session(this.session)

            await this.#registerUserAction({
                company_id: (invoice_data.company_id || this.#company_id),
                user_id: invoice_data.created_by._id,
                action_type: isUpdate ? 'update_quote_retail' : 'create_quote_retail',
                action_details: {
                    quote_id: this.#quote_id,
                    total: invoice_data.total
                }
            });

            await this.commitTransaction()
            
            // Invalidar caché de Redis para esta factura
            if (isUpdate) {
                const Redis = require('../../../../../classes/Redis')
                await Redis.delete(`invoice_data_${this.#company_id}:${this.#quote_id}`)
            }
            
            return populated_quote
        } catch (error) {
            await this.abortTransaction()
            throw error
        } finally {
            await this.endSession()
        }
    }

    async #saveInvoiceData(invoice_data){
        let quote = await this.#model_invoice.create([invoice_data], { session: this.session })
        quote = quote[0]
        if( this.#isValidObjectId((quote?._id)) === false){
            throw new this.#HttpError("La cotización no pudo ser creada.", 400, 'VALIDATION_ERROR')
        }
        this.#quote_id = quote._id
        this.#company_id = quote.company
        return quote
    }

    async #saveInvoiceLines(invoice_lines){
        if( this.#isValidObjectId(this.#company_id) === false ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if( this.#isValidObjectId(this.#quote_id) === false ) throw new this.#HttpError("El identificador de la cotización es requerido.", 400, 'VALIDATION_ERROR')

        invoice_lines = invoice_lines.map((line) => ({
            ...line,
            company: this.#company_id,
            invoice_id: this.#quote_id,
        }))

        const lines = await this.#model_invoice_lines.create(invoice_lines, { session: this.session, ordered: true })

        if( lines.length !== invoice_lines.length ){
            throw new this.#HttpError("La cotización no pudo ser creada.", 400, 'VALIDATION_ERROR')
        }

        const lines_id = lines.map((line) => line._id)
        await this.#model_invoice.updateOne({
            _id: this.#quote_id,
            company: this.#company_id,
        }, {
            $set: {
                invoice_lines: lines_id
            }
        }, { session: this.session })

        return lines
    }
}

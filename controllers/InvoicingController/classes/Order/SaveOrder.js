module.exports = class SaveOrder {
    constructor(){
        this.ValidateOrder = require('./ValidateOrder');
        
        this.model_invoice = require('../../../../database/models/Invoices');
        this.model_invoice_lines = require('../../../../database/models/InvoiceLines');
        this.model_product = require('../../../../database/models/Product');
        
        this.ObjectId = require('mongoose').Types.ObjectId
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../../classes/HttpError')

        this.company_id = null;
        this.order_id = null;
        this.mongo_session = undefined;
    }

    async exec(payload){
        this.mongo_session = await require('mongoose').startSession()
        await this.mongo_session.startTransaction()
        this.company_id = payload.company_id
        try {
            // Generar nuevo consecutivo
            const Consecutive = require('../../../../classes/Consecutive')
            const consecutive = new Consecutive({
                mongoose_model: this.model_invoice,
                consecutive_field: "order_number",
                extend_filter: {
                    invoice_type: "order"
                }
            })
            const new_consecutive = await consecutive.assign((payload?.company_id))
            payload.order_number = new_consecutive

            // Asignar tipo de factura
            payload.invoice_type = "order"

            // Validar factura tipo pedido
            const validateOrder = new this.ValidateOrder()
            payload = validateOrder.validate({...payload,
                company: this.company_id,
                created_by: payload.user
            })


            // Registrar pedido
            await this.create(payload)

            await this.mongo_session.commitTransaction()

            return await this.getResult()
        } catch (error) {
            await this.mongo_session.abortTransaction()
            throw error
        } finally {
            await this.mongo_session.endSession()
        }
    
    }

    async create(payload){
        try {
            const invoice_lines = payload.invoice_lines
            delete payload.invoice_lines
            const new_order = await this.model_invoice.create([{...payload}], { session: this.mongo_session })
            const { _id } = (new_order[0] || {})
            if( !this.isValidObjectId(_id) ) throw new this.HttpError('No se pudo completar el registro del pedido.', 400, 'VALIDATION_ERROR')

            this.order_id = _id
            await this.insertInvoiceLines(invoice_lines)
            return new_order[0]
        } catch (error) {
            throw error
        }
    }

    async insertInvoiceLines(invoice_lines) {
        try {
            invoice_lines = invoice_lines.map((line) => ({...line, company: this.company_id, invoice_id: this.order_id }))
            const product_ids = invoice_lines.map((line) => line.item_id )

            const current_products = await this.model_product.find({
                _id: { $in: product_ids },
                company: this.company_id,
                isArchived: false
            })
            .select({ _id: 1, })
            .lean()

            for( let line of invoice_lines ){
                const isValidItem = current_products.find((product) =>  new this.ObjectId(product?._id).equals( line?.item_id ) ) || null
                if( this.isValidObjectId((isValidItem?._id??"")) === false ) throw new this.HttpError(`El producto ${line?.name} no se encuentra disponible o se encuentra archivado, valide que el producto se encuentre disponible para continuar con la operación.`, 400)
            }

            const new_invoice_lines = await this.model_invoice_lines.create(invoice_lines, { session: this.mongo_session })

            await this.model_invoice.updateOne({
                _id: this.order_id,
                company: this.company_id
            }, { $set: {
                    invoice_lines: new_invoice_lines.map(({ _id }) => _id)
                }
            }, { session: this.mongo_session })


            return new_invoice_lines
        } catch (error) {
            throw error
        }
    }

    async getResult() {

        const new_order = await this.model_invoice.findOne({
            _id: this.order_id,
            company: this.company_id
        })
        .session(this.mongo_session)
        .populate({
            path: 'invoice_lines',
            select: {
                updatedAt: 0, createdAt: 0, company: 0, invoice_id: 0
            }
        })
        .select({ company: 0, updatedAt: 0 })
        .lean()

        return new_order
    }

}
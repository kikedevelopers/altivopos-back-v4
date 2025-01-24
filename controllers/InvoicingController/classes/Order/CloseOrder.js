module.exports = class CloseOrder {
    constructor(props){
        const { session=undefined } = (props || {})

        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../../classes/HttpError');
        this.model_invoice = require('../../../../database/models/Invoices');

        this.session = session;
    }

    async exec(payload) {
        try {
            const { company_id, order_id } = (payload || {})
            if( this.isValidObjectId(company_id) === false ) throw new this.HttpError("El identificador del negocio no es valido.", 400)
            if( this.isValidObjectId(order_id) === false ) throw new this.HttpError("El identificador del pedido no es valido.", 400)

            const order = await this.model_invoice.findOne({
                _id: order_id,
                company: company_id,
            })
            .session(this.session)
            .select({ isArchived: 1, invoice_type: 1, createdAt: 1, balance: 1 })

            if( (Boolean(order) === false) ) throw new this.HttpError("No se encontró una factura con los identificadores proporcionados.", 400)

            if( ((order?.isArchived) === true) ) throw new this.HttpError("El estado de la factura es ARCHIVADA no es posible continuar con la operación.", 400)

            if( (order?.invoice_type) !== "order" ) throw new this.HttpError("Este pedido ha sido procesado anteriormente.", 400)
            
            const Consecutive = require('../../../../classes/Consecutive')
            const consecutive = new Consecutive({
                mongoose_model: this.model_invoice,
                consecutive_field: "remission_number",
                extend_filter: {
                    invoice_type: "remission"
                }
            })
            const remission_number = await consecutive.assign(company_id)

            if( remission_number <= 0 ) throw new this.HttpError("No se pudo generar el consecutivo de remisión.", 400)

            order.invoice_type = "remission"
            order.remission_number = remission_number

            await order.save({ session: this.session })

            return order
        } catch (error) {
            throw error
        }
    }
}
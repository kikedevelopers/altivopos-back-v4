const ValidateInvoice = require('../ValidateInvoice')

module.exports = class ValidateOrder extends ValidateInvoice {
    constructor(){
        super()
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../../classes/HttpError')
    }

    schema(){
        const { z } = require('zod')

        let schema = this.baseSchema({
            extend: {
                order_number: z.number({ message: "El numero de pedido es requerido." }).gt(0, { message: "El numero de pedido es requerido." }),
                invoice_type: z.string({ message: "El tipo de factura es requerido." }).trim().refine((val) => val === "order", { message: "La factura debe ser de tipo 'pedido'." })
            }
        })

        schema = schema
            .transform((data) => {
                data.balance = data.invoice_totals.payable_amount
                return data
            })

        return schema
    }

    validate(payload){
        try {
            const { success, data, error } = this.schema().safeParse(payload)
            if( success === false ) throw new this.HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }

}
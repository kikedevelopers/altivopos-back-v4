module.exports = class ValidatePayments {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../../classes/HttpError');
        this.lodash = require('lodash');
        this.ref_model = {
            cash: require('../../../../database/models/Users').modelName,
            // consignment: require('../../../../database/models/Bank').name,
            advance: require('../../../../database/models/Customer').modelName,
        }
    }

    schema(){
        const { z } = require('zod')

        let schema = z.array(
            z.object({
                invoice_id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador de la factura no es válido.' }),
                company: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del negocio no es válido.' }),
                means_of_payment: z.enum(["cash", "consignment", "advance"],{  message: "El medio de pago es requerido." }),
                payment_channel: z.object({
                    _id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del medio de pago no es válido.' }),
                    name: z.string({ message: "El medio de pago es requerido." }).trim().min(3, { message: "El medio de pago es requerido." }),
                })
                .optional(),
                amount: z.number({ message: "El monto del pago es requerido." }).gt(0, { message: "El monto del pago es requerido." }),
                registeredBy: z.object({
                    _id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del usuario no es válido.' }),
                    full_name: z.string({ message: "El nombre del usuario es requerido." }).trim().min(3, { message: "El nombre del usuario es requerido." }),
                }),
            }, { message: "Un pago no cuenta con el formato especificado." }),
        { message: "Debes enviar al menos un pago para procesar." })
        .min(1,{ message: "Debes enviar al menos un pago para procesar." })
        
        schema = schema
            .transform((payments) => {
                payments.forEach((payment) => {
                    let { means_of_payment, registeredBy } = (payment || {})
                    payment.registeredBy = {
                        _id: registeredBy['_id'],
                        name: registeredBy['full_name']
                    }

                    if( (means_of_payment === "cash") ){ // Si el pago es en efectivo, el canal del pago es el usuario que registra el pago.
                        payment.payment_channel = payment.registeredBy
                    }

                    payment.ref_model = this.ref_model[means_of_payment] // Asignar la referencia al modelo según el medio de pago.
                
                    payment.amount = this.lodash.round(payment.amount, 2)
                })
                return payments
            })
            .superRefine((payments, ctx) => {

                payments.forEach((payment, index) => {
                    const { payment_channel } = (payment || {})

                    if( this.isValidObjectId(payment_channel?._id) === false ) {
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `No se pudo identificar el canal del pago.`,
                            path: ['payments', index, 'payment_channel'],
                        });
                    }
                });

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
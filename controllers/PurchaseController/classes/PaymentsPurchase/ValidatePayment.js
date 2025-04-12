module.exports = class ValidatePayment {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../../classes/HttpError');
        this.lodash = require('lodash');
        this.ref_model = {
            company: require('../../../../database/models/Company').modelName,
            bank: require('../../../../database/models/Bank').modelName,
            pocket: require('../../../../database/models/Pocket').modelName,
        }
    }

    schema() {
        const { z } = require('zod')

        let schema = z.array(
            z.object({
                purchase_id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador de la compra no es válido.' }),
                company: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del negocio no es válido.' }),
                means_of_payment: z.object({
                    _id: z.string().refine((val) => this.isValidObjectId(val), { message: 'El identificador del medio de pago no es válido.' }),
                    name: z.string().optional()
                }),
                payment_channel: z.object({
                    _id: z.string().refine((val) => this.isValidObjectId(val), { message: 'El identificador del medio de pago no es válido.' }),
                    name: z.string().optional()
                })
                    .optional(),
                amount: z.number({ message: "El monto del pago es requerido." }).gt(0, { message: "El monto del pago es requerido." }),
                payment_received: z.union([
                    z.number({ message: "El monto recibido es requerido." }).gt(0, { message: "El monto recibido es requerido." }),
                    z.date(),
                    z.string().datetime()
                ]).optional(),
                registered_by: z.object({
                    _id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del usuario no es válido.' }),
                    name: z.string().optional()
                }).optional(),
            }, { message: "Un pago no cuenta con el formato especificado." }),
            { message: "Debes enviar al menos un pago para procesar." })
            .min(1, { message: "Debes enviar al menos un pago para procesar." })

        return schema
    }

    validate(payload) {
        try {
            const { success, data, error } = this.schema().safeParse(payload)
            if (success === false) throw new this.HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}

module.exports = class ValidatePocket {
    constructor() { }

    static schema() {
        const InjectSchema = require('../../../../../classes/Schema')
        const { MOVEMENTS_TYPES } = require('../../../constants')

        const isValidObjectId = require('mongoose').isValidObjectId
        const { z } = require('zod')

        let schema = InjectSchema.documentMetadata({
            extend: {
                target: z.any().refine(value => (isValidObjectId(value) === true), { message: "La referencia de destino es inválida." }),
                movement_type: z.enum(MOVEMENTS_TYPES, { message: "El tipo de movimiento no es valido." }),
                amount: z.number({ message: "El monto es requerido." }).refine(val => val !== 0, { message: "El monto no puede ser igual a 0." }),
                source: z.any().refine(value => (isValidObjectId(value) === true), { message: "La referencia de origen es inválida." }),
            }
        })

        return schema

    }

    static validate(payload){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const { success, data, error } = ValidatePocket.schema().safeParse(payload)
            if( success === false ) throw new HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}

module.exports = class ValidatePocket {
    constructor() { }

    static schema() {
        const { ACCOUNT_TYPES, ACCOUNT_HOLDER_TYPES } = require('../../../constants')
        const InjectSchema = require('../../../../../classes/Schema')
        const { z } = require('zod')

        let schema = InjectSchema.documentMetadata({
            extend: {
                name: z.string({ message: "El nombre del banco es requerido." }).trim().min(3, { message: "El nombre del banco debe contener al menos 3 caracteres." }),
                account_number: z.string({ message: "El número de cuenta es requerido." }).trim().min(3, { message: "El número de cuenta debe contener al menos 3 caracteres." }),
                account_type: z.enum(ACCOUNT_TYPES, { message: "El tipo de cuenta es requerido." }),
                type_account_holder: z.enum(ACCOUNT_HOLDER_TYPES, { message: "El tipo de titular de la cuenta es requerido." }),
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
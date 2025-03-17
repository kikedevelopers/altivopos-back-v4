const { round } = require('lodash')

module.exports = class ValidatePocket {
    constructor() { }

    static schema(config) {
        const { ACCOUNT_TYPES, ACCOUNT_HOLDER_TYPES } = require('../../../constants')
        const InjectSchema = require('../../../../../classes/Schema')
        const { z } = require('zod')
        const ACCOUNT_NUMBER_MIN_LENGTH = 8

        const { omit=[] } = (config || {})

        let schema = InjectSchema.documentMetadata({
            extend: {
                name: z.string({ message: "El nombre del banco es requerido." }).trim().min(3, { message: "El nombre del banco debe contener al menos 3 caracteres." }),
                account_number: z.string({ message: "El número de cuenta es requerido." }).trim().min(ACCOUNT_NUMBER_MIN_LENGTH, { message: `El número de cuenta debe contener al menos ${ACCOUNT_NUMBER_MIN_LENGTH} caracteres.` }),
                account_type: z.enum(ACCOUNT_TYPES, { message: "El tipo de cuenta es requerido." }),
                type_account_holder: z.enum(ACCOUNT_HOLDER_TYPES, { message: "El tipo de titular de la cuenta es requerido." }),
                initial_balance: z.number({ message: "El saldo inicial es requerido." }).min(0, { message: "El saldo inicial debe ser mayor o igual a 0." }).default(0),
            }
        })

        schema = schema.transform((data) => {
            if( data?.initial_balance && typeof data?.initial_balance === "number" && data.initial_balance > 0 && omit.includes('initial_balance') === false ){
                data.balance = round(data.initial_balance, 2)
            }
            return data
        })

        return schema

    }

    static validate(payload, config){
        try {
            const { omit } = (config || {})
            const HttpError = require('../../../../../classes/HttpError')
            const { success, data, error } = ValidatePocket.schema({ omit }).safeParse(payload)
            if( success === false ) throw new HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
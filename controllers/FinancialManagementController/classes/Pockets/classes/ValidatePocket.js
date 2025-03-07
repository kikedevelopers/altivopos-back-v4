module.exports = class ValidatePocket {
    constructor() { }

    static schema() {
        const InjectSchema = require('../../../../../classes/Schema')
        const { z } = require('zod')
        const _ = require('lodash')

        let schema = InjectSchema.documentMetadata({
            extend: {
                name: z.string({ message: "El nombre del bolsillo es requerido." }).trim().min(3, { message: "El nombre del bolsillo debe contener al menos 3 caracteres." }),
                initial_balance: z.number({ message: "El saldo inicial es requerido." }).min(0, { message: "El saldo inicial debe ser mayor o igual que 0." }).default(0),
            }
        })

        schema = schema.transform(data => {
            data.balance = _.round((data?.initial_balance || 0), 2)
            return data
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
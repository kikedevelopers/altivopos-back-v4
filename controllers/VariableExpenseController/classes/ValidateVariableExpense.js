
module.exports = class ValidateVariableExpense {
    constructor() { }

    static schema() {
        const InjectSchema = require('../../../classes/Schema')
        const { z } = require('zod')
        const isValidObjectId = require('mongoose').isValidObjectId
        const MAX_LENGTH_DESCRIPTION_CHARACTER = 5

        let schema = InjectSchema.documentMetadata({
            extend: {
                description: z.string({ message: "La descripción del gasto es requerida." }).trim().min(MAX_LENGTH_DESCRIPTION_CHARACTER, { message: `El detalle del gasto debe contener al menos ${MAX_LENGTH_DESCRIPTION_CHARACTER} caracteres.` }),
                amount: z.number({ message: "El monto del gasto es requerido." }).refine((value) => (value > 0),{ message: "El monto del gasto debe ser superior a $ 0" }),
                source: z.any().refine(value => (isValidObjectId(value) === true), { message: "El origen del gasto es requerido." } ),
                tag: z.string().trim().optional(),
            }
        })

        return schema
            .transform((data) => {
                data.balance = data.amount
                return data
            })

    }

    static validate(payload){
        try {
            const HttpError = require('../../../classes/HttpError')
            const { success, data, error } = ValidateVariableExpense.schema().safeParse(payload)
            if( success === false ) throw new HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
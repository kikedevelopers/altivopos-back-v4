
module.exports = class CreditInfoValidate {
    constructor(){}

    static schema(){
        const { z } = require('zod')
        const { documentMetadata } = require('../../../../../classes/Schema')
        const dayjs = require('dayjs')

        let schema = documentMetadata({
            extend: {
                is_credit: z.boolean().optional().default(true),
                expiration_date: z
                    .string({ message: 'La fecha de vencimiento del crédito es requerida.' })
                    .trim()
                    .refine((value) => {
                        return (dayjs(value).isValid() === true)
                    }, { message: 'La fecha de vencimiento no tiene un formato valido.' })
                    .transform((value) => dayjs(value).startOf('day').toISOString() ),
            }
        })

        return schema
    }

    static exec(payload){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const result = CreditInfoValidate.schema().safeParse(payload)
            const { success, error, data } = result
            if( success === false ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
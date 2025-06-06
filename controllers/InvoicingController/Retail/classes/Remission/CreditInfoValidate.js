module.exports = class CreditInfoValidate {
    constructor(){}

    static schema(){
        const { z } = require('zod')
        const { documentMetadata } = require('../../../../../classes/Schema')
        const dayjs = require('dayjs')
        const customParseFormat = require('dayjs/plugin/customParseFormat')
        dayjs.extend(customParseFormat)

        let schema = documentMetadata({
            extend: {
                is_credit: z.boolean().optional().default(true),
                expiration_date: z
                    .string({ message: 'La fecha de vencimiento del crédito es requerida.' })
                    .trim()
                    .refine((value) => {
                        // Intenta parsear la fecha en formato DD-MM-YYYY
                        return (dayjs(value, ['DD-MM-YYYY', 'YYYY-MM-DD']).isValid() === true)
                    }, { message: 'La fecha de vencimiento no tiene un formato valido. Use DD-MM-YYYY.' })
                    .transform((value) => {
                        // Parsea la fecha con el formato correcto y la convierte a ISO
                        return dayjs(value, ['DD-MM-YYYY', 'YYYY-MM-DD']).endOf('day').toISOString()
                    }),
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
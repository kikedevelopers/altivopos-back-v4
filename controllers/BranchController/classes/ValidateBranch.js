module.exports = class ValidateBranch {
    constructor() {}

    static schema(config) {
        const { extend } = (config || {})
        const { z } = require('zod')
        const isValidObjectId = require('mongoose').isValidObjectId
        const Validation = require('../../../classes/Validation')

        let schema = z.object({
            name: z.string({ message: 'El nombre de la sucursal es requerido.' }).trim().min(2, { message: 'El nombre de la sucursal es requerido.' }),
            balance: z.number().min(0, { message: 'El balance no puede ser negativo.' }).optional(),
            company_id: z.any().refine((val) => isValidObjectId(val), { message: 'El identificador del negocio es requerido.' }),
            user: z.object({
                _id: z.any().refine((val) => isValidObjectId(val), { message: 'El identificador del usuario es requerido.' }),
                name: z.string({ message: 'El nombre del usuario es requerido.' }).trim().min(3, { message: 'El nombre del usuario es requerido.' }),
                last_name: z.string().trim().optional(),
            })
        })

        if (extend) schema = schema.extend(extend)

        return schema.transform((val) => {
            val = Validation.metadataTransform(val)
            return val
        })
    }

    static exec(payload, config) {
        try {
            const HttpError = require('../../../classes/HttpError')
            const result = ValidateBranch.schema(config).safeParse(payload)
            const { success, error, data } = result
            if (success === false) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}

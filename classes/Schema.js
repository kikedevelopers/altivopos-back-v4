module.exports = class Schema {
    constructor(){}

    static documentMetadata(config){
        const isValidObjectId = require('mongoose').isValidObjectId
        const { z } = require('zod')
        const { extend={} } = config

        let schema = z.object({
            company_id: z.any().refine((val) => isValidObjectId(val), { message: 'El identificador del negocio no es válido.' }),
            user: z.object({
                _id: z.any().refine((val) => isValidObjectId(val), { message: 'El identificador del usuario no es válido.' }),
                full_name: z.string({ message: "El nombre del usuario es requerido." }).trim().min(3, { message: "El nombre del usuario es requerido." }),
            }, { message: "La session del usuario es requerida." }),
            ...extend
        })

        // if( extend ) schema = schema.extend(extend)

        return schema
            .transform((data) => {
                data.company = data.company_id
                delete data.company_id

                data.created_by = {
                    _id: data.user._id,
                    name: data.user.full_name
                }
                delete data.user

                return data
            })

    }
}

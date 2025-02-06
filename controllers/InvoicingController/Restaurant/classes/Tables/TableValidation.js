module.exports = class TableValidation {
    constructor(){}

    static schema(config){
        const { omit, pick, extend } = (config || {})
        const { z } = require('zod')
        const isValidObjectId = require('mongoose').isValidObjectId
        let schema = z.object({
            name: z.string({ message: "El nombre de la mesa es requerido." }).trim().min(3, {message: "El nombre de la mesa es requerido."}),
            category: z.string().optional().nullable(),
            company_id: z.any().refine((value) => (isValidObjectId(value) === true), { message: "El identificador del negocio es requerido." }),
            user: z.object({
                _id: z.any().refine((value) => (isValidObjectId(value) === true), { message: "El identificador del usuario es requerido." }),
                name: z.string({ message: "El nombre del usuario es requerido." }).trim().min(3, {message: "El nombre del usuario es requerido."}),
                last_name: z.string().trim().optional(),
            })
        })

        if( (Boolean(omit) === true) ) schema = schema.omit(omit)
        if( (Boolean(pick) === true) ) schema = schema.pick(pick)
        if( (Boolean(extend) === true) ) schema = schema.extend(extend)

        return schema
            .transform((table) => {
                const category = (table?.category || "")
                const haveCategory = ((category??"").trim().length >= 2)
                let new_table_category = null

                table.company = table.company_id

                table.created_by = {
                    _id: table.user._id,
                    name: `${table.user.name} ${table?.user?.last_name || ""}`.trim()
                }

                const new_table = {
                    name: table['name'],
                    created_by: table['created_by'],
                    company: table['company']
                }

                if( haveCategory === true ) {
                    new_table_category = {
                        name: table['category'],
                        created_by: table['created_by'],
                        company: table['company']
                    }
                }

                return {
                    table: new_table,
                    table_category: new_table_category
                }
            })
    }

    static exec(payload, config){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const result = TableValidation.schema(config).safeParse(payload)
            const { success, error, data } = result
            if( success === false ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
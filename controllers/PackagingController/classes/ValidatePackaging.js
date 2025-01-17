module.exports = class SavePackaging {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../classes/HttpError')
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            name: z.string({ message: "El nombre es requerido." }).trim().min(2, { message: "El nombre es requerido." }),
            value: z.number({ message: "El valor es requerido." }).min(1, { message: "El valor debe ser mayor a 0." }),
            company_id: z.any().refine((val) => this.isValidObjectId(val))
        })
    }

    validateSchema(payload){
        try {
            const { success, data, error } = this.schema().safeParse(payload)
            if( success === false ) throw new this.HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
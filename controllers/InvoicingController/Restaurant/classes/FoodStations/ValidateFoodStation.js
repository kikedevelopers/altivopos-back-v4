
module.exports = class ValidateFoodStation {
    constructor() { }

    static schema() {
        const InjectSchema = require('../../../../../classes/Schema')
        // const isValidObjectId = require('mongoose').isValidObjectId
        const { z } = require('zod')
        const MIN_LENGTH_CHARACTERS_NAME = 8

        let schema = InjectSchema.documentMetadata({
            extend: {
                name: z.string({ message: "El nombre de la estación es requerido o tiene un formato invalido." }).trim().min(MIN_LENGTH_CHARACTERS_NAME, { message: `El nombre de la estación debe contar con al menos ${MIN_LENGTH_CHARACTERS_NAME} caracteres.` })
            }
        })

        return schema

    }

    static validate(payload){
        try {
            const HttpError = require('../../../../../classes/HttpError')
            const { success, data, error } = ValidateFoodStation.schema().safeParse(payload)
            if( success === false ) throw new HttpError(error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}
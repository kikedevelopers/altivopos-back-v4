const HttpError = require('../../../classes/HttpError')

module.exports = class Session {
    constructor() {
        this.user_model = require('../../../database/models/Users'),
        this.pass = require('../../../utils/Password')
        this.token = require('../../../utils/Token')
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            email: z
                .string({ message: "El correo electrónico es requerido." })
                .trim()
                .email({ message: "El correo electrónico no tiene un formato válido." })
                .min(5, { message: "El correo electrónico es requerido." }),
            password: z
                .string({ message: "La contraseña es requerida." })
                .trim()
                .min(8, { message: "La contraseña debe tener al menos 8 caracteres." }),
        })
    }

    async validateSchema(payload){
        try {
            const result = this.schema().safeParse(payload)
            return result
        } catch (error) {
            throw error
        }
    }

    async login(payload) {
        try {
            const { success, data, error } = await this.validateSchema(payload)
            if( !success ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
    
            const { email, password } = data
            const user = await this.user_model.findOne({ email }).select({ name: 1, last_name: 1, user_type: 1, password: 1 }).lean()
            if( !user ) throw new HttpError('El correo electrónico no se encuentra registrado.', 401, 'UNAUTHORIZED')
            
            const pass = await this.pass.compare(password, user?.password)
            if( !pass ) throw new HttpError('La contraseña es incorrecta.', 401, 'UNAUTHORIZED')
            const { user_type, _id, name, last_name } = (user || {})

            const token = await this.token.create({ user_id: _id, user_type })

            return {
                full_name: `${name} ${last_name}`,
                token,
            }
        } catch (error) {
            throw error
        }
    
        
    }
}
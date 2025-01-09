const HttpError = require('../../../classes/HttpError')

module.exports = class RegisterAdmin {
    constructor() {
        this.user_model = require('../../../database/models/Users'),
        this.company_model = require('../../../database/models/Company'),
        this.pass = require('../../../utils/Password')
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            name: z
                .string({ message: "El nombre es requerido." })
                .trim()
                .min(3, { message: "El nombre es requerido." }),
            last_name: z
                .string()
                .trim()
                .optional(),
            email: z
                .string({ message: "El correo electrónico es requerido." })
                .trim()
                .email({ message: "El correo electrónico no tiene un formato válido." })
                .min(5, { message: "El correo electrónico es requerido." }),
            password: z
                .string({ message: "La contraseña es requerida." })
                .trim()
                .min(8, { message: "La contraseña debe tener al menos 8 caracteres." }),
            company_name: z
                .string({ message: "La razón social es requerida." })
                .trim()
                .min(2, { message: "La razón social es requerida." }),
        })
    }

    async exec(payload) {
        const session = await this.user_model.startSession()

        try {
            const registerAdmin_schema = this.schema()
            const { success, data, error } = registerAdmin_schema.safeParse(payload)
            if( !success ) throw new HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')

            let { name, last_name, email, password, company_name } = (data || {})
            password = await this.pass.encrypt(password)
            
            session.startTransaction()

            const user = new this.user_model()
            user.name = name
            user.last_name = last_name
            user.email = email
            user.password = password
            await user.save({ session })
            const user_id = user._id
            if( !Boolean(user_id) ) throw new HttpError('Error al registrar el usuario.', 404, 'UNFINISHED_OPERATION')

            const company = new this.company_model()
            company.name = company_name
            await company.save({ session })

            user.company = company._id
            await user.save({ session })

            const resp = {
                ...user.toJSON(),
                company: {...company.toJSON()}
            }
            delete resp.password

            await session.commitTransaction();

            return resp
        } catch (error) {
            await session.abortTransaction();
            throw error
        } finally {
            await session.endSession();
        }
    }
}
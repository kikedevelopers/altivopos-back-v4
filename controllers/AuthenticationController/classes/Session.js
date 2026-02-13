const HttpError = require('../../../classes/HttpError')

module.exports = class Session {
    constructor() {
        this.user_model = require('../../../database/models/Users'),
        this.employee_model = require('../../../database/models/Employees'),
        this.pass = require('../../../utils/Password')
        this.token = require('../../../utils/Token')
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            email: z
                .string({ message: "El correo electrónico es requerido." })
                .trim()
                .email({ message: "El correo electrónico no tiene un formato válido." })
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

            // Primero buscamos en el modelo de usuarios
            let user = await this.user_model.findOne({ email }).select({ name: 1, last_name: 1, user_type: 1, password: 1}).populate({ path: 'company', select: { name: 1, isArchived: 1 }}).lean()
            if(user && user.company && user.company.isArchived){
                throw new HttpError('Usuario bloqueado.', 401, 'UNAUTHORIZED')
            }
            let isEmployee = false

            // Si no encontramos un usuario, buscamos en el modelo de empleados
            if (!user) {
                const employee = await this.employee_model.findOne({ 
                    email, 
                    allow_login: true, // Solo empleados con permiso de login
                    status: 'active',  // Solo empleados activos
                    isArchived: false  // Solo empleados no archivados
                }).select({ 
                    name: 1, 
                    last_name: 1,  
                    password: 1, 
                    type_user: 1,
                    roles: 1,
                    company: 1
                }).lean()
                
                if (employee) {
                    user = employee
                    isEmployee = true
                } else {
                    throw new HttpError('El correo electrónico no se encuentra registrado o no tiene permisos de acceso.', 401, 'UNAUTHORIZED')
                }
            }
            
            // Verificamos la contraseña
            const pass = await this.pass.compare(password, user?.password)
            if (!pass) throw new HttpError('La contraseña es incorrecta.', 401, 'UNAUTHORIZED')

            // Extraemos los datos necesarios según el tipo de usuario
            const { _id, name, last_name } = user
            const user_type = isEmployee ? user.type_user : user.user_type
            
            // Actualizar la fecha del último inicio de sesión
            const currentDate = new Date().toISOString()
            if (isEmployee) {
                await this.employee_model.updateOne(
                    { _id },
                    { $set: { last_login_date: currentDate } }
                )
            } else {
                await this.user_model.updateOne(
                    { _id },
                    { $set: { last_login_date: currentDate } }
                )
            }
            
            // Creamos el token con datos adicionales para empleados
            const tokenData = { user_id: _id, user_type }
            if (isEmployee) {
                tokenData.is_employee = true
                tokenData.company_id = user.company
                tokenData.roles = user.roles
            }
            
            const token = await this.token.create(tokenData)

            return {
                full_name: [name, last_name].filter(Boolean).join(' '),
                token,
                user_type,
                is_employee: isEmployee
            }
        } catch (error) {
            throw error
        }
    }
    
    async logout(payload) {
        try {
            const { user_id } = payload
            if (!user_id) throw new HttpError('El identificador del usuario es requerido.', 400, 'VALIDATION_ERROR')
            
            // En un sistema con manejo de tokens en base de datos, aquí invalidaríamos el token
            // Como usamos JWT sin estado, simplemente retornamos éxito
            // El frontend se encargará de eliminar el token de las cookies
            
            return {
                success: true,
                message: 'Sesión cerrada exitosamente'
            }
        } catch (error) {
            throw error
        }
    }
}
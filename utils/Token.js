const jwt = require('jsonwebtoken')

module.exports = {
    create: async (payload) => {
        try {
            const dayjs = require('dayjs')
            const getEnv = require('../utils/getEnv')
            const SECRET_KEY = getEnv("SECRET_KEY")
            
            // Extraemos los datos del payload
            const { user_id, user_type, ...extraData } = payload
            
            // Configuración de expiración según el tipo de usuario
            const expiresIn = {
                super: dayjs().add(1, 'year').diff(dayjs(), 'seconds'), // Super administrador
                development: dayjs().add(1, 'year').diff(dayjs(), 'seconds'), // Usuario especial de desarrollo
                admin: dayjs().add(1, 'week').diff(dayjs(), 'seconds'),
                user: dayjs().endOf('day').diff(dayjs(), 'seconds'),
                employee: dayjs().add(12, 'hours').diff(dayjs(), 'seconds'), // Empleado regular
                cashier: dayjs().add(12, 'hours').diff(dayjs(), 'seconds')   // Cajero
            }
            
            // Si no existe una configuración específica para el tipo de usuario, usamos la de usuario regular
            const tokenExpiration = expiresIn[user_type] || expiresIn.user
            
            // Creamos el payload del token
            const tokenPayload = {
                user_id,
                user_type,
                ...extraData
            }
            
            // Firmamos el token
            const token = jwt.sign(tokenPayload, SECRET_KEY, { expiresIn: tokenExpiration })

            return token
        } catch (error) {
            throw error
        }
    },

    verify: async (token) => {
        try {
            const getEnv = require('../utils/getEnv')
            const SECRET_KEY = getEnv("SECRET_KEY")
            const isValid = jwt.verify(token, SECRET_KEY)

            return isValid
        } catch (error) {
            if (error.message === "jwt malformed") {
                throw { message: "El token no tiene un formato valido.", status: 401, code: 'INVALID_TOKEN' }
            } else if (error.name === "TokenExpiredError") {
                throw { message: "El token ha expirado.", status: 401, code: 'TOKEN_EXPIRED' }
            } else {
                throw error
            }
        }
    }
    
}
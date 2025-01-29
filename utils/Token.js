const jwt = require('jsonwebtoken')

module.exports = {
    create: async ({ user_id, user_type }) => {
        try {
            const dayjs = require('dayjs')
            const getEnv = require('../utils/getEnv')
            const SECRET_KEY = getEnv("SECRET_KEY")
            const expiresIn = {
                development: dayjs().add(1, 'year').diff(dayjs(), 'seconds'), // Usuario especial de desarrollo
                admin: dayjs().add(1, 'week').diff(dayjs(), 'seconds'),
                user: dayjs().endOf('day').diff(dayjs(), 'seconds')
            }

            const token = jwt.sign({
                user_id,
            }, SECRET_KEY, { expiresIn: expiresIn[user_type] })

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
            if( (error.message === "jwt malformed") ) throw { message: "El token no tiene un formato valido." }
            throw error
        }
    }
    
}
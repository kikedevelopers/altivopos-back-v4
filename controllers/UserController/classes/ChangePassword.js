const HttpError = require('../../../classes/HttpError')
const isValidObjectId = require('mongoose').isValidObjectId
const bcrypt = require('bcryptjs');

module.exports = class ChangePassword {
    constructor() {
        this.model = require('../../../database/models/Users')
    }

    async data(payload) {
        try {
            const { user_id, password } = payload
            
            if(isValidObjectId(user_id) === false) throw new HttpError('ID de usuario inválido.', 400, 'INVALID_ID')
            
            if(!password) throw new HttpError('La nueva contraseña es requerida.', 400, 'PASSWORD_REQUIRED')
            
            const user = await this.model.findById(user_id)
            if(!user) throw new HttpError('No se encontró el usuario.', 404, 'USER_NOT_FOUND')
            
            const salt = await bcrypt.genSalt(10)
            const hashedPassword = await bcrypt.hash(password, salt)
            
            const data = await this.model.findByIdAndUpdate(
                user_id, 
                { password: hashedPassword },
                { new: true }
            )
            
            const response = data.toObject()
            delete response.password
            
            return response
        } catch (error) {
            throw error
        }
    }
}
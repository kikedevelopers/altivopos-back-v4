module.exports = class MyInfo {
    constructor() {
        this.model = require('../../../database/models/Users')
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../classes/HttpError')
    }

    async data(payload) {
        try {
            const { user_id } = payload
            
            if(this.isValidObjectId(user_id) === false) throw new this.HttpError('ID de usuario inválido.', 400, 'INVALID_ID')
            
            const user = await this.model
                .findById(user_id)
                .select({ password: 0 })
                .populate('company', 'name _id')
            if(!user) throw new this.HttpError('No se encontró el usuario.', 404, 'USER_NOT_FOUND')
            
            return user
        } catch (error) {
            throw error
        }
    }
}
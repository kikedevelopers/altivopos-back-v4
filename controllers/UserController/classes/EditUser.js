
const User = require('../../../database/models/Users')
const HttpError = require('../../../classes/HttpError')
const isValidObjectId = require('mongoose').isValidObjectId

module.exports = class EditUser {
    
    constructor() {
        this.model = User
    }

    async data(payload) {
        try {
            const { user_id, ...bodyData } = payload
            
            // Validar ID de usuario
            if(isValidObjectId(user_id) === false) throw new HttpError('ID de usuario inválido.', 400, 'INVALID_ID')
            
            // Verificar que el usuario existe
            const user = await this.model.findById(user_id)
            if(!user) throw new HttpError('No se encontró el usuario.', 404, 'USER_NOT_FOUND')
            
            // Filtrar solo los campos permitidos
            const allowedFields = ['name', 'last_name', 'email', 'balance']
            const updateData = {}
            
            // Solo incluir campos permitidos en el objeto de actualización
            Object.keys(bodyData).forEach(key => {
                if (allowedFields.includes(key)) {
                    updateData[key] = bodyData[key]
                }
            })
            
            // Si no hay campos para actualizar, lanzar error
            if (Object.keys(updateData).length === 0) {
                throw new HttpError('No se proporcionaron campos válidos para actualizar.', 400, 'NO_VALID_FIELDS')
            }
            
            // Actualizar usuario con los campos permitidos
            const data = await this.model.findByIdAndUpdate(
                user_id, 
                updateData, 
                { new: true }
            )
            
            // Eliminar la contraseña del objeto de respuesta por seguridad
            const response = data.toObject()
            delete response.password
            
            return response
        } catch (error) {
            throw error
        }
    }
}

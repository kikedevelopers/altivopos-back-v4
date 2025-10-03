const User = require('../../../database/models/Users')
const Company = require('../../../database/models/Company')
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
            const allowedFields = ['name', 'last_name', 'email', 'balance', 'phone_number']
            const updateData = {}
            
            // Solo incluir campos permitidos en el objeto de actualización
            Object.keys(bodyData).forEach(key => {
                if (allowedFields.includes(key)) {
                    updateData[key] = bodyData[key]
                }
            })

            // Si se recibe businessName, actualizar la compañía asociada
            if (typeof bodyData.businessName === 'string' && bodyData.businessName.trim().length > 0) {
                if (!user.company) {
                    throw new HttpError('El usuario no tiene compañía asociada.', 400, 'USER_WITHOUT_COMPANY')
                }
                await Company.findByIdAndUpdate(
                    user.company,
                    { $set: { name: bodyData.businessName.trim() } },
                    { new: true }
                )
            }

            // Si no hay campos para actualizar, lanzar error
            if (Object.keys(updateData).length === 0 && typeof bodyData.businessName !== 'string') {
                throw new HttpError('No se proporcionaron campos válidos para actualizar.', 400, 'NO_VALID_FIELDS')
            }
            
            // Actualizar usuario con los campos permitidos
            const data = Object.keys(updateData).length > 0
                ? await this.model.findByIdAndUpdate(
                    user_id, 
                    updateData, 
                    { new: true }
                )
                : await this.model.findById(user_id)
            
            // Eliminar la contraseña del objeto de respuesta por seguridad
            const response = data.toObject()
            delete response.password
            
            return response
        } catch (error) {
            throw error
        }
    }
}

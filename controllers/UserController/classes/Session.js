module.exports = class Session {
    constructor() {
        this.user_model = require('../../../database/models/Users');
        this.employee_model = require('../../../database/models/Employees');
        this.company_model = require('../../../database/models/Company');
    }

    async data({ user_id }){
        try {
            // Primero intentamos buscar en la colección de usuarios
            let userData = await this.user_model.findOne({
                _id: user_id
            })
            .select({ updatedAt: 0, password: 0 })
            .populate({
                path: 'company',
                select: { updatedAt: 0, createdAt: 0 }
            })
            .lean();
            
            // Si no encontramos al usuario, buscamos en la colección de empleados
            if (!userData) {
                userData = await this.employee_model.findOne({
                    _id: user_id
                })
                .select({ updatedAt: 0, password: 0 })
                .populate({
                    path: 'company',
                    select: { updatedAt: 0, createdAt: 0 }
                })
                .lean();
            }
            
            return userData;
        } catch (error) {
            console.error('Error al buscar usuario:', error);
            return null;
        }
    }
}
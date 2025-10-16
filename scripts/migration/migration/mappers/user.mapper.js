const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Users (V3) → Users (V4)
 */

class UserMapper {
    /**
     * Transforma un documento de Users V3 a Users V4
     */
    transform(userDoc) {
        if (!userDoc) return null;

        // Mapear empresa si existe
        let company = null;
        if (userDoc.company) {
            company = userDoc.company; // Ya debería estar migrada con el mismo ID
        }

        // Mapear rol si existe
        let role = null;
        if (userDoc.role) {
            role = idMapper.get('Role', userDoc.role.toString());
        }

        return {
            _id: userDoc._id,
            company: company,
            
            // Información de autenticación
            username: userDoc.username || userDoc.email || '',
            email: userDoc.email || '',
            password: userDoc.password || '', // Mantener hash de contraseña
            
            // Información personal
            name: userDoc.name || '',
            lastname: userDoc.lastname || '',
            phone: userDoc.phone || '',
            
            // Rol
            role: role,
            
            // Estado
            status: userDoc.status || 'active',
            isVerified: userDoc.isVerified || false,
            
            // Tokens y sesiones
            resetPasswordToken: userDoc.resetPasswordToken || null,
            resetPasswordExpires: userDoc.resetPasswordExpires || null,
            
            // Campos de auditoría
            isArchived: userDoc.isArchived || false,
            createdAt: userDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.email) {
            errors.push('El email es requerido');
        }

        if (!transformedDoc.password) {
            errors.push('La contraseña es requerida');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new UserMapper();
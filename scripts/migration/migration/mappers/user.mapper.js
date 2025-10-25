const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Users (V3) → Users (V4)
 * V3: Users tiene name, lastName, email, password, rol, active, verifiedAccount
 * V4: Users tiene name, last_name, email, password, company, user_type, phone_number, balance
 * 
 * NOTA: V3 NO tiene campo company, se debe pasar como parámetro
 */

class UserMapper {
    /**
     * Transforma un documento de Users V3 a Users V4
     * @param {Object} userDoc - Documento de usuario de V3
     * @param {ObjectId} companyId - ID de la empresa a asignar (V3 no tiene company)
     */
    transform(userDoc, companyId = null) {
        if (!userDoc) return null;

        // Determinar user_type basado en rol (si existe)
        let user_type = 'admin'; // Por defecto
        // En V3 no podemos saber el tipo sin consultar el rol, usar 'user' por defecto

        return {
            _id: userDoc._id,
            
            // Empresa (NO existe en V3, se pasa como parámetro)
            company: companyId,
            
            // Información personal (V3: lastName → V4: last_name)
            name: userDoc.name || '',
            last_name: userDoc.lastName || '',
            
            // Autenticación
            email:  userDoc.email || '',
            password: userDoc.password || '', // Mantener hash de contraseña
            
            // Tipo de usuario (NO existe en V3, usar default)
            user_type: user_type,
            
            // Última conexión (V3: lastConnection Date → V4: last_login_date String)
            // cleanV3Document() ya convirtió las fechas a strings ISO
            last_login_date: userDoc.lastConnection || null,
            
            // Teléfono (V3: phone → V4: phone_number)
            phone_number: userDoc.phone || '',
            
            // Balance (mismo en V3 y V4)
            balance: userDoc.balance || 0,
            
            // Timestamps
            createdAt: userDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre es requerido');
        }

        if (!transformedDoc.email) {
            errors.push('El email es requerido');
        }

        if (!transformedDoc.password) {
            errors.push('La contraseña es requerida');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.user_type || !['super', 'admin', 'user'].includes(transformedDoc.user_type)) {
            errors.push('El tipo de usuario debe ser "super", "admin" o "user"');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new UserMapper();
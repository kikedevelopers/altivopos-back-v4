const { Types } = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Employees (V3) → Employees (V4)
 * V3: Employees tiene business, lastName, numberPhone, rol, cashier
 * V4: Employees tiene company, last_name, number_phone, roles, type_user
 */

class EmployeeMapper {
    /**
     * Transforma un documento de Employees V3 a Employees V4
     */
    transform(employeeDoc) {
        if (!employeeDoc) return null;

        // Mapear rol (V3: rol → V4: roles)
        let roles = null;
        if (employeeDoc.rol) {
            roles = idMapper.get('Roles', employeeDoc.rol.toString());
        }

        // Determinar tipo de usuario (V3: cashier Boolean → V4: type_user String)
        let type_user = 'employee';
        if (employeeDoc.cashier === true) {
            type_user = 'cashier';
        }

        // Determinar si puede iniciar sesión (si tiene password)
        let allow_login = false;
        if (employeeDoc.password) {
            allow_login = true;
        }

        // Convertir última conexión a string
        let last_login_date = null;
        if (employeeDoc.lastConnection) {
            last_login_date = null//employeeDoc.lastConnection.toISOString();
        }

        return {
            _id: employeeDoc._id,
            company: employeeDoc.business, // V3: business → V4: company
            
            // Información personal
            name: employeeDoc.name || '',
            last_name: employeeDoc.lastName || '', // V3: lastName → V4: last_name
            email: employeeDoc.email || 'employeeDoc.name@test.com',
            number_phone: employeeDoc.numberPhone || '', // V3: numberPhone → V4: number_phone
            
            // Contraseña
            password: employeeDoc.password || null,
            
            // Rol (V3: rol → V4: roles)
            roles: roles || new Types.ObjectId('68d2c373e86688f2f888c8d5'),
            
            // Estado
            status: employeeDoc.status || 'active',
            
            // Tipo de usuario (V3: cashier Boolean → V4: type_user String)
            type_user: type_user,
            
            // Balance
            balance: employeeDoc.balance || 0,
            
            // Permisos de login
            allow_login: allow_login,
            
            // Última conexión (V3: lastConnection Date → V4: last_login_date String)
            last_login_date: last_login_date,
            
            // Auditoría
            isArchived: employeeDoc.isArchived || false,
            createdAt: employeeDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del empleado es requerido');
        }

        if (!transformedDoc.last_name) {
            errors.push('El apellido del empleado es requerido');
        }

        if (!transformedDoc.email) {
            errors.push('El email del empleado es requerido');
        }

        if (!transformedDoc.number_phone) {
            errors.push('El teléfono del empleado es requerido');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.roles) {
            errors.push('El rol es requerido');
        }

        if (transformedDoc.balance === undefined || transformedDoc.balance < 0) {
            errors.push('El balance no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new EmployeeMapper();
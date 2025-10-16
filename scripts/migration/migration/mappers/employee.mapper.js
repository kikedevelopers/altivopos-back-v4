const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Employees (V3) → Employees (V4)
 */

class EmployeeMapper {
    /**
     * Transforma un documento de Employees V3 a Employees V4
     */
    transform(employeeDoc) {
        if (!employeeDoc) return null;

        // Mapear rol si existe
        let role = null;
        if (employeeDoc.role) {
            role = idMapper.get('Role', employeeDoc.role.toString());
        }

        return {
            _id: employeeDoc._id,
            company: employeeDoc.company,
            
            // Información personal
            name: employeeDoc.name || '',
            lastname: employeeDoc.lastname || '',
            email: employeeDoc.email || '',
            phone: employeeDoc.phone || '',
            address: employeeDoc.address || '',
            
            // Documento de identificación
            document_type: employeeDoc.document_type || null,
            document_number: employeeDoc.document_number || '',
            
            // Rol y permisos
            role: role,
            
            // Estado
            status: employeeDoc.status || 'active',
            
            // Campos de auditoría
            created_by: employeeDoc.created_by || null,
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

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new EmployeeMapper();
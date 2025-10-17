/**
 * Mapper para transformar Roles (V3) → Roles (V4)
 * V3: Roles tiene business, name, internalName, createdBy, privileges, status, permissions
 * V4: Roles tiene company, name, internalName, createdBy, privileges, status, permissions, isArchived
 */

class RoleMapper {
    /**
     * Transforma un documento de Roles V3 a Roles V4
     */
    transform(roleDoc) {
        if (!roleDoc) return null;

        return {
            _id: roleDoc._id,
            company: roleDoc.business, // V3: business → V4: company
            name: roleDoc.name || '',
            internalName: roleDoc.internalName || '',
            
            // Creador (mismo formato en V3 y V4)
            createdBy: roleDoc.createdBy || 'user',
            
            // Privilegios y permisos (mismo formato en V3 y V4)
            privileges: roleDoc.privileges || 'limited',
            permissions: roleDoc.permissions || [],
            
            // Estado (mismo formato en V3 y V4)
            status: roleDoc.status || 'active',
            
            // Campo nuevo en V4
            isArchived: false, // V3 no tiene isArchived
            
            // Timestamps
            createdAt: roleDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del rol es requerido');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.createdBy || !['system', 'user'].includes(transformedDoc.createdBy)) {
            errors.push('El campo createdBy debe ser "system" o "user"');
        }

        if (!transformedDoc.privileges || !['all', 'limited'].includes(transformedDoc.privileges)) {
            errors.push('El campo privileges debe ser "all" o "limited"');
        }

        if (!transformedDoc.status || !['active', 'locked'].includes(transformedDoc.status)) {
            errors.push('El campo status debe ser "active" o "locked"');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new RoleMapper();
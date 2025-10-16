/**
 * Mapper para transformar Roles (V3) → Roles (V4)
 */

class RoleMapper {
    /**
     * Transforma un documento de Roles V3 a Roles V4
     */
    transform(roleDoc) {
        if (!roleDoc) return null;

        return {
            _id: roleDoc._id,
            company: roleDoc.company,
            name: roleDoc.name || '',
            internalName: roleDoc.internalName || roleDoc.internal_name || '',
            description: roleDoc.description || '',
            
            // Privilegios y permisos
            privileges: roleDoc.privileges || 'limited',
            permissions: roleDoc.permissions || [],
            
            // Estado
            status: roleDoc.status || 'active',
            
            // Campos de auditoría
            createdBy: roleDoc.createdBy || roleDoc.created_by || null,
            isArchived: roleDoc.isArchived || false,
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

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new RoleMapper();
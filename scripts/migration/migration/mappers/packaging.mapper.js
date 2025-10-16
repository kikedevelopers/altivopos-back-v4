/**
 * Mapper para transformar Packaging (V3) → Packaging (V4)
 */

class PackagingMapper {
    /**
     * Transforma un documento de Packaging V3 a Packaging V4
     */
    transform(packagingDoc) {
        if (!packagingDoc) return null;

        return {
            _id: packagingDoc._id,
            company: packagingDoc.company,
            name: packagingDoc.name || '',
            description: packagingDoc.description || '',
            unit: packagingDoc.unit || '',
            quantity: packagingDoc.quantity || 1,
            
            // Campos de auditoría
            created_by: packagingDoc.created_by || null,
            isArchived: packagingDoc.isArchived || false,
            createdAt: packagingDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del empaque es requerido');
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

module.exports = new PackagingMapper();
/**
 * Mapper para transformar Categories (V3) → Category (V4)
 */

class CategoryMapper {
    /**
     * Transforma un documento de Categories V3 a Category V4
     */
    transform(categoryDoc) {
        if (!categoryDoc) return null;

        return {
            _id: categoryDoc._id,
            company: categoryDoc.company,
            name: categoryDoc.name || '',
            description: categoryDoc.description || '',
            
            // Campos de auditoría
            created_by: categoryDoc.created_by || null,
            isArchived: categoryDoc.isArchived || false,
            createdAt: categoryDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre de la categoría es requerido');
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

module.exports = new CategoryMapper();
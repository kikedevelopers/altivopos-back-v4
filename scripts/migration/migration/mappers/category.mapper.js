/**
 * Mapper para transformar Categories (V3) → Category (V4)
 * V3: Categories tiene business
 * V4: Category tiene company, created_by (requerido)
 */

class CategoryMapper {
    /**
     * Transforma un documento de Categories V3 a Category V4
     * @param {Object} categoryDoc - Documento de categoría de V3
     * @param {Object} defaultUser - Usuario por defecto para created_by
     */
    transform(categoryDoc, defaultUser = null) {
        if (!categoryDoc) return null;

        // V4 requiere created_by
        const created_by = defaultUser ? {
            _id: defaultUser._id || '', 
            name: defaultUser.name || ''
        } : null;

        return {
            _id: categoryDoc._id,
            company: categoryDoc.business, // V3: business → V4: company
            name: categoryDoc.name || '',
            
            // Usuario que creó (nuevo en V4)
            created_by: created_by,
            
            // Auditoría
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

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CategoryMapper();
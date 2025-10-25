/**
 * Mapper para transformar Hauliers (V3) → Hauliers (V4)
 * V3: Hauliers tiene business, name
 * V4: Hauliers tiene company, name, isArchived
 */

class HaulierMapper {
    /**
     * Transforma un documento de Hauliers V3 a Hauliers V4
     */
    transform(haulierDoc) {
        if (!haulierDoc) return null;

        return {
            _id: haulierDoc._id,
            company: haulierDoc.business, // V3: business → V4: company
            name: haulierDoc.name || '',
            
            // Campo nuevo en V4
            isArchived: false, // V3 no tiene este campo
            
            // Timestamps
            createdAt: haulierDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del transportista es requerido');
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

module.exports = new HaulierMapper();
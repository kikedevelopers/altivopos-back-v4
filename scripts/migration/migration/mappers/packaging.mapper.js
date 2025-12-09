/**
 * Mapper para transformar Packaging (V3) → Packaging (V4)
 * V3: Packaging tiene business, name, quantity, isArchived
 * V4: Packaging tiene company, name, value, isArchived (sin timestamps)
 */

class PackagingMapper {
    /**
     * Crea un empaque por defecto "UNIDAD"
     */
    createDefault(companyId) {
        const { ObjectId } = require('mongodb');

        return {
            _id: new ObjectId(),
            company: new ObjectId(companyId),
            name: 'UNIDAD',
            value: 1,
            isArchived: false
        };
    }

    /**
     * Transforma un documento de Packaging V3 a Packaging V4
     */
    transform(packagingDoc) {
        if (!packagingDoc) return null;

        return {
            _id: packagingDoc._id,
            company: packagingDoc.business, // V3: business → V4: company
            name: packagingDoc.name || '',

            // V3: quantity → V4: value
            value: (typeof packagingDoc.quantity === 'number') ? packagingDoc.quantity : 0,

            // Estado
            isArchived: packagingDoc.isArchived || false

            // NOTA: V4 NO tiene timestamps (createdAt, updatedAt)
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

        if (transformedDoc.value === undefined || transformedDoc.value < 0) {
            errors.push('El valor no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PackagingMapper();
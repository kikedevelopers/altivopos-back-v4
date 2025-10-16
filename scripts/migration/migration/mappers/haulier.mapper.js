/**
 * Mapper para transformar Hauliers (V3) → Hauliers (V4)
 */

class HaulierMapper {
    /**
     * Transforma un documento de Hauliers V3 a Hauliers V4
     */
    transform(haulierDoc) {
        if (!haulierDoc) return null;

        return {
            _id: haulierDoc._id,
            company: haulierDoc.company,
            name: haulierDoc.name || '',
            contact_name: haulierDoc.contact_name || '',
            phone: haulierDoc.phone || '',
            email: haulierDoc.email || '',
            address: haulierDoc.address || '',
            vehicle_plate: haulierDoc.vehicle_plate || '',
            
            // Campos de auditoría
            created_by: haulierDoc.created_by || null,
            isArchived: haulierDoc.isArchived || false,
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
/**
 * Mapper para transformar DynamicBoxes/MasterBox (V3) → Pocket (V4)
 */

class PocketMapper {
    /**
     * Transforma un documento de DynamicBoxes o MasterBox V3 a Pocket V4
     */
    transform(boxDoc, isMasterBox = false) {
        if (!boxDoc) return null;

        return {
            _id: boxDoc._id,
            company: boxDoc.company,
            name: boxDoc.name || (isMasterBox ? 'Caja Principal' : ''),
            description: boxDoc.description || '',
            
            // Balance inicial
            initial_balance: boxDoc.initial_balance || 0,
            current_balance: boxDoc.current_balance || boxDoc.balance || 0,
            
            // Tipo de bolsillo
            pocket_type: isMasterBox ? 'main' : 'secondary',
            
            // Estado
            is_active: boxDoc.is_active !== undefined ? boxDoc.is_active : true,
            
            // Campos de auditoría
            created_by: boxDoc.created_by || null,
            isArchived: boxDoc.isArchived || false,
            createdAt: boxDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del bolsillo es requerido');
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

module.exports = new PocketMapper();
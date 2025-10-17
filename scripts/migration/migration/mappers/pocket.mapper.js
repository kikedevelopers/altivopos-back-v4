/**
 * Mapper para transformar DynamicBoxes (V3) → Pocket (V4)
 * V3: DynamicBoxes tiene business, name, amount, user
 * V4: Pocket tiene company, name, balance, created_by, isArchived
 */

class PocketMapper {
    /**
     * Transforma un documento de DynamicBoxes V3 a Pocket V4
     */
    transform(boxDoc) {
        if (!boxDoc) return null;

        // Transformar user → created_by
        let created_by = null;
        if (boxDoc.user && boxDoc.user._id) {
            created_by = {
                _id: boxDoc.user._id,
                name: `${boxDoc.user.name || ''} ${boxDoc.user.lastName || ''}`.trim()
            };
        }

        return {
            _id: boxDoc._id,
            company: boxDoc.business, // V3: business → V4: company
            name: boxDoc.name || '',
            
            // V3: amount → V4: balance
            balance: boxDoc.amount || 0,
            
            // V3: user → V4: created_by
            created_by: created_by,
            
            // Estado (no existe en V3)
            isArchived: false,
            
            // Timestamps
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

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        if (transformedDoc.balance === undefined || transformedDoc.balance < 0) {
            errors.push('El balance no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PocketMapper();
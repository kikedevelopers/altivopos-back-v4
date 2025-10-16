/**
 * Mapper para transformar Banks (V3) → Bank (V4)
 */

class BankMapper {
    /**
     * Transforma un documento de Banks V3 a Bank V4
     */
    transform(bankDoc) {
        if (!bankDoc) return null;

        return {
            _id: bankDoc._id,
            company: bankDoc.company,
            name: bankDoc.name || '',
            account_number: bankDoc.account_number || '',
            account_type: bankDoc.account_type || '',
            
            // Campos de auditoría
            created_by: bankDoc.created_by || null,
            isArchived: bankDoc.isArchived || false,
            createdAt: bankDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del banco es requerido');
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

module.exports = new BankMapper();
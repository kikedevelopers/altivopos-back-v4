/**
 * Mapper para transformar Provider (V3) → Provider (V4)
 */

class ProviderMapper {
    /**
     * Transforma un documento de Provider V3 a Provider V4
     */
    transform(providerDoc) {
        if (!providerDoc) return null;

        return {
            _id: providerDoc._id,
            company: providerDoc.company,
            
            // Información básica
            name: providerDoc.name || '',
            contact_name: providerDoc.contact_name || '',
            email: providerDoc.email || '',
            phone: providerDoc.phone || '',
            address: providerDoc.address || '',
            
            // Documento de identificación
            document_type: providerDoc.document_type || null,
            document_number: providerDoc.document_number || '',
            
            // Información adicional
            notes: providerDoc.notes || '',
            
            // Campos de auditoría
            created_by: providerDoc.created_by || null,
            isArchived: providerDoc.isArchived || false,
            createdAt: providerDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del proveedor es requerido');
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

module.exports = new ProviderMapper();
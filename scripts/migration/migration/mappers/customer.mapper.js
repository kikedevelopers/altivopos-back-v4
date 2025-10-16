/**
 * Mapper para transformar Customers (V3) → Customer (V4)
 */

class CustomerMapper {
    /**
     * Transforma un documento de Customers V3 a Customer V4
     */
    transform(customerDoc) {
        if (!customerDoc) return null;

        return {
            _id: customerDoc._id,
            company: customerDoc.company,
            
            // Información básica
            name: customerDoc.name || '',
            lastname: customerDoc.lastname || '',
            email: customerDoc.email || '',
            phone: customerDoc.phone || '',
            address: customerDoc.address || '',
            
            // Documento de identificación
            document_type: customerDoc.document_type || null,
            document_number: customerDoc.document_number || '',
            
            // Información adicional
            notes: customerDoc.notes || '',
            
            // Campos de auditoría
            created_by: customerDoc.created_by || null,
            isArchived: customerDoc.isArchived || false,
            createdAt: customerDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del cliente es requerido');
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

module.exports = new CustomerMapper();
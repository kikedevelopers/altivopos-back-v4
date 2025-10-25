/**
 * Mapper para transformar Customers (V3) → Customer (V4)
 * V3: Customers tiene business, identificationNumber, phoneNumber, objetos embebidos
 * V4: Customer tiene company, document_number, phone_number, objetos con estructura específica
 */

class CustomerMapper {
    /**
     * Transforma un documento de Customers V3 a Customer V4
     */
    transform(customerDoc) {
        if (!customerDoc) return null;

        // Transformar tipo de documento (V3: ObjectId → V4: { _id, id, name })
        let type_document_identification = null;
        if (customerDoc.dian_documentType) {
            type_document_identification = {
                _id: customerDoc.dian_documentType,
                id: null, // No disponible en V3
                name: null // No disponible en V3
            };
        }

        // Transformar departamento (V3: ObjectId → V4: { _id, id, name })
        let department = null;
        if (customerDoc.dian_department) {
            department = {
                _id: customerDoc.dian_department,
                id: null,
                name: null
            };
        }

        // Transformar municipio (V3: ObjectId → V4: { _id, id, name })
        let municipality = null;
        if (customerDoc.dian_municipality) {
            municipality = {
                _id: customerDoc.dian_municipality,
                id: null,
                name: null
            };
        } else if (customerDoc.city && customerDoc.city._id) {
            // Si no hay dian_municipality, usar city
            municipality = {
                _id: customerDoc.city._id,
                id: null,
                name: customerDoc.city.name || null
            };
        }

        // Transformar tipo de organización (V3: dian_typeOfPerson → V4: type_organization)
        let type_organization = null;
        if (customerDoc.dian_typeOfPerson) {
            type_organization = {
                _id: customerDoc.dian_typeOfPerson,
                id: null,
                name: null
            };
        }

        return {
            _id: customerDoc._id,
            company: customerDoc.business, // V3: business → V4: company
            
            // Información básica
            name: customerDoc.name || '',
            business_name: customerDoc.businessName || '',
            
            // Documento de identificación
            type_document_identification: type_document_identification,
            document_number: customerDoc.identificationNumber ? customerDoc.identificationNumber.toString() : '',
            dv: customerDoc.dv ? customerDoc.dv.toString() : '',
            
            // Contacto
            phone_number: customerDoc.phoneNumber || '',
            email: customerDoc.email || '',
            address: customerDoc.address || '',
            
            // Ubicación
            city: customerDoc.city && customerDoc.city.name ? customerDoc.city.name : '',
            department: department,
            municipality: municipality,
            
            // Tipo de organización
            type_organization: type_organization,
            
            // Campos opcionales (no existen en V3)
            type_liability: null,
            type_regime: null,
            
            // Balance
            balance: customerDoc.balance || 0,
            
            // Observaciones
            observations: '', // V3 no tiene este campo
            
            // Auditoría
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

        if (transformedDoc.balance === undefined || transformedDoc.balance < 0) {
            errors.push('El balance no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CustomerMapper();
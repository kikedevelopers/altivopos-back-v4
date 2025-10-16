const mongoose = require('mongoose');

/**
 * Mapper para transformar Business (V3) → Company (V4)
 */

class CompanyMapper {
    /**
     * Transforma un documento de Business a Company
     */
    transform(businessDoc) {
        if (!businessDoc) return null;

        return {
            _id: businessDoc._id, // Mantener el mismo ID
            name: businessDoc.business_name || '',
            nit: businessDoc.nit || '',
            address: businessDoc.address || '',
            phone: businessDoc.phone || '',
            email: businessDoc.email || '',
            logo: businessDoc.logo || null,
            
            // Campos nuevos en V4 - asignar valores por defecto
            type_point_of_sale: null, // Debe configurarse manualmente
            type_regime: null, // Debe configurarse manualmente
            type_liability: null, // Debe configurarse manualmente
            type_organization: null, // Debe configurarse manualmente
            type_document_identification: businessDoc.document_type || null,
            municipality: null, // Debe configurarse manualmente
            
            // Campos de auditoría
            created_by: businessDoc.created_by || null,
            isArchived: businessDoc.isArchived || false,
            createdAt: businessDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre de la empresa es requerido');
        }

        if (!transformedDoc.nit) {
            errors.push('El NIT es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CompanyMapper();
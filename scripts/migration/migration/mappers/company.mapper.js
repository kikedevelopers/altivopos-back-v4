const mongoose = require('mongoose');

/**
 * Mapper para transformar Business (V3) → Company (V4)
 * V3: Business tiene name, phone, email, address, nit, userId, businessCode
 * V4: Company tiene name, apidian_token, balance, isArchived
 */

class CompanyMapper {
    /**
     * Transforma un documento de Business V3 a Company V4
     */
    transform(businessDoc) {
        if (!businessDoc) return null;

        const { ObjectId } = require('mongodb');

        return {
            _id: new ObjectId(businessDoc._id), // Ya es string gracias a cleanV3Document()
            name: businessDoc.name || '',
            
            // Token de facturación electrónica (no existe en V3)
            apidian_token: null,
            
            // Balance inicial (no existe en V3)
            balance: 0,
            
            // Estado de archivo
            isArchived: !businessDoc.active, // V3: active → V4: isArchived (invertido)
            
            // Timestamps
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

        if (transformedDoc.balance === undefined || transformedDoc.balance < 0) {
            errors.push('El balance no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CompanyMapper();
const mongoose = require('mongoose');

/**
 * Mapper para transformar BusinessSetting (V3) → CompanyConfig (V4)
 * V3: BusinessSetting tiene business, reports.showOrderInSalesReport
 * V4: CompanyConfig tiene company, pos (requerido), is_electronic_billing_active
 */

class CompanyConfigMapper {
    /**
     * Transforma un documento de BusinessSetting V3 a CompanyConfig V4
     * @param {Object} settingDoc - Documento de configuración de V3
     * @param {String} defaultPosId - ID del tipo de POS por defecto (requerido en V4)
     */
    transform(settingDoc, defaultPosId = '679b9e11ddc9c880afc015be') {
        if (!settingDoc) return null;

        return {
            _id: settingDoc._id,
            company: settingDoc.business, // V3: business → V4: company
            
            // POS por defecto (requerido en V4, no existe en V3)
            pos: new mongoose.Types.ObjectId(defaultPosId),
            
            // Facturación electrónica (no existe en V3)
            is_electronic_billing_active: false,
            
            // Timestamps
            createdAt: settingDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.pos) {
            errors.push('El tipo de POS es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CompanyConfigMapper();
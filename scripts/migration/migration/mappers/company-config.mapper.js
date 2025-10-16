/**
 * Mapper para transformar BusinessSetting (V3) → CompanyConfig (V4)
 */

class CompanyConfigMapper {
    /**
     * Transforma un documento de BusinessSetting V3 a CompanyConfig V4
     */
    transform(settingDoc) {
        if (!settingDoc) return null;

        return {
            _id: settingDoc._id,
            company: settingDoc.company,
            
            // Configuraciones generales
            currency: settingDoc.currency || 'COP',
            timezone: settingDoc.timezone || 'America/Bogota',
            date_format: settingDoc.date_format || 'DD/MM/YYYY',
            
            // Configuraciones de facturación
            invoice_prefix: settingDoc.invoice_prefix || '',
            invoice_consecutive: settingDoc.invoice_consecutive || 1,
            enable_electronic_billing: settingDoc.enable_electronic_billing || false,
            
            // Configuraciones de inventario
            low_stock_alert: settingDoc.low_stock_alert || false,
            allow_negative_stock: settingDoc.allow_negative_stock || false,
            
            // Configuraciones de POS
            auto_print_invoice: settingDoc.auto_print_invoice || false,
            require_customer: settingDoc.require_customer || false,
            
            // Configuraciones de impresión
            printer_type: settingDoc.printer_type || 'thermal',
            paper_size: settingDoc.paper_size || '80mm',
            
            // Campos de auditoría
            created_by: settingDoc.created_by || null,
            isArchived: settingDoc.isArchived || false,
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

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new CompanyConfigMapper();
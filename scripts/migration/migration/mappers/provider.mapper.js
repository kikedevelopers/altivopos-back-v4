/**
 * Mapper para transformar Provider (V3) → Provider (V4)
 * V3: Provider tiene business, nit, phone, representative, city, tax, bank info
 * V4: Provider tiene company, document_number, phone_number, agent, created_by (requerido), payment_information
 */

class ProviderMapper {
    /**
     * Transforma un documento de Provider V3 a Provider V4
     * @param {Object} providerDoc - Documento de proveedor de V3
     * @param {Object} defaultUser - Usuario por defecto para created_by (requerido en V4)
     */
    transform(providerDoc, defaultUser = null) {
        if (!providerDoc) return null;

        // V4 requiere created_by
        const created_by = defaultUser ? {
            _id: defaultUser._id,
            name: defaultUser.name || 'Usuario'
        } : null;

        // Transformar información de pago (V3: campos separados → V4: objeto payment_information)
        const payment_information = {
            bank: providerDoc.bank || '',
            type_of_bank_account: providerDoc.typeOfBankAccount || '',
            bank_account_number: providerDoc.bankAccountNumber || '',
            bank_agreement_number: providerDoc.bankAgreementNumber || ''
        };

        // Transformar tipo de documento (V3: no existe → V4: type_document_identification)
        let type_document_identification = null;
        if (providerDoc.tax && providerDoc.tax._id) {
            // Si tiene tax, podríamos usarlo como referencia
            type_document_identification = {
                _id: providerDoc.tax._id,
                id: null,
                name: providerDoc.tax.name || null
            };
        }

        return {
            _id: providerDoc._id,
            company: providerDoc.business, // V3: business → V4: company
            
            // Información básica
            name: providerDoc.name || '',
            
            // Usuario creador (requerido en V4, no existe en V3)
            created_by: created_by,
            
            // Representante (V3: representative → V4: agent)
            agent: providerDoc.representative || '',
            
            // Balance
            balance: providerDoc.balance || 0,
            
            // Documento (V3: nit → V4: document_number)
            document_number: providerDoc.nit || '',
            dv: '', // V3 no tiene dv
            
            // Contacto (V3: phone → V4: phone_number)
            phone_number: providerDoc.phone || '',
            
            // Tipo de documento
            type_document_identification: type_document_identification,
            
            // Código
            code: providerDoc.code || '',
            
            // Dirección
            address: providerDoc.address || '',
            
            // Información de pago
            payment_information: payment_information,
            
            // Auditoría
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

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new ProviderMapper();
const mongoose = require('mongoose');


/**
 * Mapper para transformar Banks (V3) → Bank (V4)
 * V3: Banks tiene business, accountNumber, accountType
 * V4: Bank tiene company, account_number, account_type, type_account_holder, created_by
 */

class BankMapper {
    /**
     * Transforma un documento de Banks V3 a Bank V4
     * @param {Object} bankDoc - Documento de banco de V3
     * @param {Object} defaultUser - Usuario por defecto para created_by
     */
    transform(bankDoc, defaultUser = null) {
        if (!bankDoc) return null;

        // Determinar tipo de titular (V4 requiere este campo nuevo)
        // Como V3 no lo tiene, usar un valor por defecto
        const type_account_holder = 'natural_person'; // Opciones: 'natural_person', 'legal_person'

        // V4 requiere created_by
        const created_by = defaultUser ? {
            _id: defaultUser._id || new mongoose.Types.ObjectId(),
            name: defaultUser.name || 'Usuario'
        } : null;

        return {
            _id: bankDoc._id,
            company: bankDoc.business, // V3: business → V4: company
            name: bankDoc.name || '',
            
            // V3: accountNumber → V4: account_number
            // Si no tiene número de cuenta válido, generar uno único usando el _id
            // Valores inválidos: null, undefined, '', '0', 0
            account_number: (bankDoc.accountNumber && bankDoc.accountNumber !== '0' && bankDoc.accountNumber !== 0) 
                ? bankDoc.accountNumber 
                : `MIGRADO-${bankDoc._id}`,
            
            // V3: accountType → V4: account_type
            account_type:'current_account', // Default: 'current_account'
            
            // Nuevo campo en V4 (no existe en V3)
            type_account_holder: type_account_holder,
            
            // Balance
            balance: bankDoc.balance || 0,
            
            // Usuario que creó (nuevo en V4)
            created_by: created_by,
            
            // Auditoría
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

        // account_number es opcional, se genera automáticamente si no existe

        if (!transformedDoc.account_type) {
            errors.push('El tipo de cuenta es requerido');
        }

        if (!transformedDoc.type_account_holder) {
            errors.push('El tipo de titular es requerido');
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

module.exports = new BankMapper();
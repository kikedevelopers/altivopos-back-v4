const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar PurchasePaymentHistory (V3) → PurchasePayments (V4)
 */

class PurchasePaymentMapper {
    /**
     * Transforma un documento de PurchasePaymentHistory V3 a PurchasePayments V4
     */
    transform(paymentDoc) {
        if (!paymentDoc) return null;

        // Mapear compra si existe
        let purchase = null;
        if (paymentDoc.purchase) {
            purchase = idMapper.get('Purchase', paymentDoc.purchase.toString());
        }

        // Mapear bolsillo si existe
        let pocket = null;
        if (paymentDoc.pocket || paymentDoc.box) {
            const pocketId = paymentDoc.pocket || paymentDoc.box;
            pocket = idMapper.get('Pocket', pocketId.toString());
        }

        return {
            _id: paymentDoc._id || new mongoose.Types.ObjectId(),
            company: paymentDoc.company,
            
            // Referencia a la compra
            purchase: purchase,
            ref_model: 'Purchase',
            
            // Información del pago
            amount: paymentDoc.amount || 0,
            payment_date: paymentDoc.payment_date || paymentDoc.date || new Date(),
            payment_method: paymentDoc.payment_method || 'cash',
            
            // Bolsillo/Caja
            pocket: pocket,
            
            // Referencia de pago
            payment_reference: paymentDoc.payment_reference || '',
            
            // Observaciones
            notes: paymentDoc.notes || '',
            
            // Campos de auditoría
            created_by: paymentDoc.created_by || null,
            isArchived: paymentDoc.isArchived || false,
            createdAt: paymentDoc.createdAt || new Date(),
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

        if (!transformedDoc.purchase) {
            errors.push('La compra es requerida');
        }

        if (!transformedDoc.amount || transformedDoc.amount <= 0) {
            errors.push('El monto debe ser mayor a 0');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PurchasePaymentMapper();
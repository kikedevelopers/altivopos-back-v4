const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar PurchasePaymentHistory (V3) → PurchasePayments (V4)
 * V3: PurchasePaymentHistory tiene business, purchaseId, box, boxRef, user, isBank
 * V4: PurchasePayments tiene company, purchase_id, means_of_payment, payment_channel, registered_by
 */

class PurchasePaymentMapper {
    /**
     * Transforma un documento de PurchasePaymentHistory V3 a PurchasePayments V4
     * @param {Object} paymentDoc - Documento de pago de V3
     * @param {Object} defaultPaymentMethod - Método de pago por defecto (requerido en V4)
     * @param {Object} defaultUser - Usuario por defecto para registered_by
     */
    transform(paymentDoc, defaultPaymentMethod = null, defaultUser = null) {
        if (!paymentDoc) return null;

        // Mapear compra (V3: purchaseId → V4: purchase_id)
        let purchase_id = null;
        if (paymentDoc.purchaseId) {
            const mappedId = idMapper.get('Purchase', paymentDoc.purchaseId.toString());
            purchase_id = mappedId || paymentDoc.purchaseId; // Usar el ID original si no hay mapeo
        }

        // Transformar método de pago (V4 requiere means_of_payment)
        let means_of_payment = null;
        if (defaultPaymentMethod) {
            means_of_payment = {
                _id: defaultPaymentMethod._id,
                name: defaultPaymentMethod.name || 'Efectivo'
            };
        }

        // Determinar ref_model y payment_channel basado en isBank y boxRef
        let ref_model = 'Purchase';
        let payment_channel = null;

        if (paymentDoc.isBank && paymentDoc.boxRef) {
            // Si es pago bancario
            ref_model = 'Bank';
            const bankId = idMapper.get('Bank', paymentDoc.boxRef.toString());
            payment_channel = {
                _id: bankId || paymentDoc.boxRef,
                name: paymentDoc.box || 'Banco'
            };
        } else if (paymentDoc.boxRef) {
            // Si tiene boxRef, probablemente es un Pocket (DynamicBox)
            const pocketId = idMapper.get('Pocket', paymentDoc.boxRef.toString());
            if (pocketId) {
                ref_model = 'Users'; // En V4, los pagos van a Users
                payment_channel = {
                    _id: pocketId,
                    name: paymentDoc.box || 'Caja'
                };
            } else {
                // Fallback: usar la compra como canal
                payment_channel = {
                    _id: purchase_id || null,
                    name: paymentDoc.box || 'Compra'
                };
            }
        } else {
            // Sin boxRef, usar la compra como canal
            payment_channel = {
                _id: purchase_id || null,
                name: paymentDoc.box || 'Compra'
            };
        }

        // Transformar usuario (V3: user → V4: registered_by)
        let registered_by = null;
        if (paymentDoc.user && paymentDoc.user._id) {
            registered_by = {
                _id: paymentDoc.user._id,
                name: `${paymentDoc.user.name || ''} ${paymentDoc.user.lastName || ''}`.trim()
            };
        } else if (defaultUser) {
            // Usar usuario por defecto si no hay usuario en el pago
            registered_by = {
                _id: defaultUser._id,
                name: defaultUser.name || 'Usuario Sistema'
            };
        }

        // Si no hay payment_channel válido, usar valores por defecto
        if (!payment_channel || !payment_channel._id) {
            if (purchase_id) {
                payment_channel = {
                    _id: purchase_id,
                    name: 'Compra'
                };
                ref_model = 'Purchase';
            } else if (defaultUser) {
                payment_channel = {
                    _id: defaultUser._id,
                    name: 'Usuario Sistema'
                };
                ref_model = 'Users';
            }
        }

        return {
            _id: paymentDoc._id,
            company: paymentDoc.business, // V3: business → V4: company
            
            // Referencia a la compra (V3: purchaseId → V4: purchase_id)
            purchase_id: purchase_id,
            
            // Método de pago (requerido en V4)
            means_of_payment: means_of_payment,
            
            // Modelo de referencia y canal de pago
            ref_model: ref_model,
            payment_channel: payment_channel,
            
            // Monto
            amount: paymentDoc.amount || 0,
            
            // Usuario que registró (V3: user → V4: registered_by)
            registered_by: registered_by,
            
            // Auditoría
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

        if (!transformedDoc.purchase_id) {
            errors.push('La compra es requerida');
        }

        if (transformedDoc.amount == null || transformedDoc.amount < 0) {
            errors.push('El monto no puede ser negativo');
        }

        if (!transformedDoc.means_of_payment || !transformedDoc.means_of_payment._id) {
            errors.push('El método de pago es requerido');
        }

        if (!transformedDoc.payment_channel || !transformedDoc.payment_channel._id) {
            errors.push('El canal de pago es requerido');
        }

        if (!transformedDoc.registered_by || !transformedDoc.registered_by._id) {
            errors.push('El usuario que registró es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PurchasePaymentMapper();
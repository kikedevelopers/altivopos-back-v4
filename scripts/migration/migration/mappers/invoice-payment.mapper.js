const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar SalesCreditHistory (V3) → InvoicePayments (V4)
 * V3: SalesCreditHistory tiene business, saleId, wallet, boxName, refId, user, amount
 * V4: InvoicePayments tiene company, invoice_id, means_of_payment, payment_channel, registered_by
 */

class InvoicePaymentMapper {
    /**
     * Transforma un documento de SalesCreditHistory V3 a InvoicePayments V4
     * @param {Object} paymentDoc - Documento de pago de V3
     * @param {Object} defaultPaymentMethod - Método de pago por defecto (requerido en V4)
     */
    transform(paymentDoc, defaultPaymentMethod = null) {
        if (!paymentDoc) return null;

        // Mapear venta (V3: saleId → V4: invoice_id)
        let invoice_id = null;
        if (paymentDoc.saleId) {
            invoice_id = idMapper.get('Invoice', paymentDoc.saleId.toString());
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
        let ref_model = 'Users'; // Por defecto, pagos de ventas van a Users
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
            // Si tiene boxRef, probablemente es un Pocket (DynamicBox) o User
            const pocketId = idMapper.get('Pocket', paymentDoc.boxRef.toString());
            if (pocketId) {
                ref_model = 'Users';
                payment_channel = {
                    _id: pocketId,
                    name: paymentDoc.box || 'Caja'
                };
            } else {
                // Intentar como usuario
                payment_channel = {
                    _id: paymentDoc.boxRef,
                    name: paymentDoc.box || 'Usuario'
                };
            }
        } else if (paymentDoc.user && paymentDoc.user._id) {
            // Sin boxRef, usar el usuario como canal
            payment_channel = {
                _id: paymentDoc.user._id,
                name: `${paymentDoc.user.name || ''} ${paymentDoc.user.lastName || ''}`.trim()
            };
        }

        // Transformar usuario (V3: user → V4: registered_by)
        let registered_by = null;
        if (paymentDoc.user && paymentDoc.user._id) {
            registered_by = {
                _id: paymentDoc.user._id,
                name: `${paymentDoc.user.name || ''} ${paymentDoc.user.lastName || ''}`.trim()
            };
        }

        return {
            _id: paymentDoc._id,
            company: paymentDoc.business, // V3: business → V4: company
            
            // Referencia a la factura (V3: saleId → V4: invoice_id)
            invoice_id: invoice_id,
            
            // Método de pago (requerido en V4)
            means_of_payment: means_of_payment,
            
            // Modelo de referencia y canal de pago
            ref_model: ref_model,
            payment_channel: payment_channel,
            
            // Montos
            amount: paymentDoc.amount || 0,
            payment_received: paymentDoc.amount || 0, // En V3 no hay diferencia, usar el mismo
            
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

        if (!transformedDoc.invoice_id) {
            errors.push('La factura es requerida');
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

module.exports = new InvoicePaymentMapper();
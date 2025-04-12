const RegisterMovement = require("./RegisterMovement");

module.exports = class PurchasePaymentMovement extends RegisterMovement {
    constructor(props) {
        // Indicar que la sesión es externa para evitar que RegisterMovement inicie una nueva transacción
        super({...props, isSessionExternal: true});
        this.HttpError = require('../../../../../classes/HttpError');
        this.model_purchase = require('../../../../../database/models/Purchases');
        this.model_purchase_payments = require('../../../../../database/models/PurchasePayments');
    }

    /**
     * Registra un movimiento de pago de compra
     * @param {Object} payload - Datos del pago
     * @returns {Promise<Object>} - Movimiento registrado
     */
    async exec(payload) {
        try {
            const { purchase_id, company_id, amount, payment_channel, means_of_payment, user } = (payload || {});

            // Validar que todos los campos requeridos estén presentes
            if (!purchase_id) throw new this.HttpError('El identificador de la compra es requerido.', 400, 'VALIDATION_ERROR');
            if (!company_id) throw new this.HttpError('El identificador de la empresa es requerido.', 400, 'VALIDATION_ERROR');
            if (!amount || amount <= 0) throw new this.HttpError('El monto del pago debe ser mayor a 0.', 400, 'VALIDATION_ERROR');
            if (!payment_channel?._id) throw new this.HttpError('El canal de pago es requerido.', 400, 'VALIDATION_ERROR');
            if (!means_of_payment?._id) throw new this.HttpError('El medio de pago es requerido.', 400, 'VALIDATION_ERROR');
            if (!user?._id) throw new this.HttpError('El usuario es requerido.', 400, 'VALIDATION_ERROR');
            
            // Verificar que los IDs sean válidos
            const mongoose = require('mongoose');
            const isValidObjectId = mongoose.isValidObjectId;
            
            if (!isValidObjectId(purchase_id)) {
                console.error('ID de compra inválido:', purchase_id);
                throw new this.HttpError('El identificador de la compra no es válido.', 400, 'VALIDATION_ERROR');
            }
            
            if (!isValidObjectId(company_id)) {
                console.error('ID de empresa inválido:', company_id);
                throw new this.HttpError('El identificador de la empresa no es válido.', 400, 'VALIDATION_ERROR');
            }
            
            console.log('Buscando compra con ID:', purchase_id, 'en empresa:', company_id);
            
            // Obtener la compra para validar
            const purchase = await this.model_purchase.findOne({ 
                _id: purchase_id, 
                company: company_id,
                isArchived: false
            })
            .session(this.session) // Asegurar que se use la sesión de MongoDB
            .select({ total: 1, purchase_payments: 1, provider: 1 })
            .populate({
                path: 'purchase_payments',
                match: { isArchived: false },
                select: { amount: 1 }
            })
            .lean();
            
            if (!purchase) {
                console.error('No se encontró la compra con ID:', purchase_id, 'en empresa:', company_id);
                throw new this.HttpError('No se encontró la compra especificada.', 400, 'VALIDATION_ERROR');
            }
            
            console.log('Compra encontrada:', { purchase_id: purchase._id.toString(), total: purchase.total });

            // Calcular saldo pendiente
            const total_payments = purchase.purchase_payments.reduce((total, payment) => (total + (payment?.amount || 0)), 0);
            const total_purchase = purchase.total || 0;
            const current_balance = total_purchase - total_payments;

            if (amount > current_balance) throw new this.HttpError('El monto del pago es mayor al saldo pendiente.', 400, 'VALIDATION_ERROR');

            // Determinar la fuente y destino del movimiento
            // En pagos de compras, la fuente es el canal de pago (Company, Bank, Pocket) y el destino es el proveedor (representado por la compra)
            let source = null;
            let source_entity = null;

            // Imprimir información detallada sobre el medio de pago para depuración
            console.log('Medio de pago recibido:', {
                id: means_of_payment._id,
                name: means_of_payment.name,
                value: means_of_payment.value,
                fullObject: JSON.stringify(means_of_payment)
            });

            // Normalizar el nombre del medio de pago (puede venir en diferentes formatos)
            const paymentMethodName = (means_of_payment.name || '').toLowerCase().trim();
            const paymentMethodValue = (means_of_payment.value || '').toLowerCase().trim();
            
            console.log('Medio de pago normalizado:', { paymentMethodName, paymentMethodValue });
            
            // La fuente del movimiento depende del medio de pago seleccionado en el frontend
            // Primero intentamos con el nombre, luego con el valor si está disponible
            if (paymentMethodName.includes('efectivo') || paymentMethodName === 'cash' || paymentMethodValue === 'cash') {
                source = payment_channel._id;
                source_entity = 'Company';
                console.log('Medio de pago identificado como: Efectivo/Cash');
            } else if (paymentMethodName.includes('banco') || paymentMethodName.includes('bank') || 
                       paymentMethodName.includes('consignación') || paymentMethodName.includes('consignacion') || 
                       paymentMethodValue === 'bank' || paymentMethodValue === 'consignment') {
                source = payment_channel._id;
                source_entity = 'Bank';
                console.log('Medio de pago identificado como: Banco/Bank/Consignación');
            } else if (paymentMethodName.includes('bolsillo') || paymentMethodName.includes('pocket') || 
                       paymentMethodName.includes('adelanto') || paymentMethodName.includes('advance') || 
                       paymentMethodValue === 'pocket' || paymentMethodValue === 'advance') {
                source = payment_channel._id;
                source_entity = 'Pocket';
                console.log('Medio de pago identificado como: Bolsillo/Pocket/Adelanto');
            } else {
                console.error('Medio de pago no reconocido:', paymentMethodName, paymentMethodValue);
                throw new this.HttpError(`El medio de pago "${means_of_payment.name}" no es válido.`, 400, 'VALIDATION_ERROR');
            }

            // El destino del movimiento es la compra (que representa el pago al proveedor)
            const target = purchase_id;
            const target_entity = 'Purchase';

            // Crear el movimiento con los campos exactos que espera el esquema
            const movement_data = {
                company_id: company_id, // Debe ser company_id, no company (Schema.js lo transforma)
                user: {
                    _id: user._id,
                    full_name: user.full_name || user.name || 'Usuario' // Asegurar que siempre tenga un valor
                },
                target,
                target_entity,
                source,
                source_entity,
                amount,
                movement_type: 'purchase_payment'
            };
            
            console.log('Datos del movimiento a registrar:', {
                company_id: company_id,
                user: {
                    _id: user._id,
                    full_name: user.full_name || user.name || 'Usuario'
                },
                target,
                target_entity,
                source,
                source_entity,
                amount,
                movement_type: 'purchase_payment'
            });

            // Registrar el movimiento usando la clase padre
            return await super.exec(movement_data);
        } catch (error) {
            throw error;
        }
    }
};

const RegisterMovement = require("./RegisterMovement");

module.exports = class PurchasePaymentMovement extends RegisterMovement {
    constructor(props) {
        super(props);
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

            if (!purchase_id) throw new this.HttpError('El identificador de la compra es requerido.', 400, 'VALIDATION_ERROR');
            if (!company_id) throw new this.HttpError('El identificador de la empresa es requerido.', 400, 'VALIDATION_ERROR');
            if (!amount || amount <= 0) throw new this.HttpError('El monto del pago debe ser mayor a 0.', 400, 'VALIDATION_ERROR');
            if (!payment_channel?._id) throw new this.HttpError('El canal de pago es requerido.', 400, 'VALIDATION_ERROR');
            if (!means_of_payment?._id) throw new this.HttpError('El medio de pago es requerido.', 400, 'VALIDATION_ERROR');
            if (!user?._id) throw new this.HttpError('El usuario es requerido.', 400, 'VALIDATION_ERROR');

            // Obtener la compra para validar
            const purchase = await this.model_purchase.findOne({ 
                _id: purchase_id, 
                company: company_id,
                isArchived: false
            })
            .select({ total: 1, purchase_payments: 1, provider: 1 })
            .populate({
                path: 'purchase_payments',
                match: { isArchived: false },
                select: { amount: 1 }
            })
            .lean();

            if (!purchase) throw new this.HttpError('No se encontró la compra especificada.', 400, 'VALIDATION_ERROR');

            // Calcular saldo pendiente
            const total_payments = purchase.purchase_payments.reduce((total, payment) => (total + (payment?.amount || 0)), 0);
            const total_purchase = purchase.total || 0;
            const current_balance = total_purchase - total_payments;

            if (amount > current_balance) throw new this.HttpError('El monto del pago es mayor al saldo pendiente.', 400, 'VALIDATION_ERROR');

            // Determinar la fuente y destino del movimiento
            // En pagos de compras, la fuente es el canal de pago (Company, Bank, Pocket) y el destino es el proveedor (representado por la compra)
            let source = null;
            let source_entity = null;

            // La fuente del movimiento depende del medio de pago seleccionado en el frontend
            switch (means_of_payment.name.toLowerCase()) {
                case 'cash':
                    source = payment_channel._id;
                    source_entity = 'Company';
                    break;
                case 'bank':
                    source = payment_channel._id;
                    source_entity = 'Bank';
                    break;
                case 'pocket':
                    source = payment_channel._id;
                    source_entity = 'Pocket';
                    break;
                default:
                    throw new this.HttpError('El medio de pago no es válido.', 400, 'VALIDATION_ERROR');
            }

            // El destino del movimiento es la compra (que representa el pago al proveedor)
            const target = purchase_id;
            const target_entity = 'Purchase';

            // Crear el movimiento
            const movement_data = {
                company: company_id,
                target,
                target_entity,
                source,
                source_entity,
                amount,
                movement_type: 'purchase_payment',
                created_by: {
                    _id: user._id,
                    name: user.full_name || user.name
                }
            };

            // Registrar el movimiento usando la clase padre
            return await super.exec(movement_data);
        } catch (error) {
            throw error;
        }
    }
};

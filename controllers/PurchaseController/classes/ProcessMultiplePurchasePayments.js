const MongoSession = require("../../../classes/MongoSession");
const HttpError = require("../../../classes/HttpError");
const mongoose = require("mongoose");

/**
 * Clase para procesar pagos para múltiples facturas utilizando operaciones bulkWrite
 * para mejorar el rendimiento cuando se procesan varios pagos simultáneamente.
 */
module.exports = class ProcessMultiplePurchasePayments extends MongoSession {
    constructor({ session }) {
        super(session);
        this.model_purchase_payments = require('../../../database/models/PurchasePayments');
        this.model_purchase = require('../../../database/models/Purchases');
        this.PurchasePaymentMovement = require('../../FinancialManagementController/classes/Movements/classes/PurchasePaymentMovement');
        this.ValidatePayment = require('./PaymentsPurchase/ValidatePayment');
    }

    /**
     * Procesa pagos para múltiples facturas
     * @param {Object} payload - Datos para procesar los pagos
     * @param {String} payload.company_id - ID de la empresa
     * @param {Object} payload.user - Información del usuario
     * @param {Array} payload.purchases - Array de compras con sus pagos
     * @returns {Object} - Resultado del procesamiento
     */
    async processPurchasePayments(payload) {
        let result;
        let transactionCommitted = false;
        
        try {
            await this.startTransaction();
            const { company_id, user, purchases } = payload;

            if (!purchases || !Array.isArray(purchases) || purchases.length === 0) {
                throw new HttpError("No se proporcionaron compras para procesar", 400);
            }

            // Procesar los pagos en lote
            result = await this.#processPurchasePayments(company_id, user, purchases);

            await this.commitTransaction();
            transactionCommitted = true;
            
            return {
                payload: result
            };
        } catch (error) {
            if (!transactionCommitted) {
                await this.abortTransaction();
            }
            throw new HttpError(error.message, 500);
        } finally {
            await this.endSession();
        }
    }

    /**
     * Procesa pagos para múltiples facturas utilizando bulkWrite
     * @param {String} company_id - ID de la empresa
     * @param {Object} user - Información del usuario
     * @param {Array} purchases - Array de compras con sus pagos
     * @returns {Object} - Resultado del procesamiento con compras exitosas y fallidas
     */
    async #processPurchasePayments(company_id, user, purchases) {
        // Preparar arrays para almacenar operaciones
        const allPayments = [];
        const purchaseUpdates = [];
        const movementOperations = [];
        const purchaseMap = new Map();
        const validatePayment = new this.ValidatePayment();
        
        // Verificar y preparar todos los pagos primero
        for (const purchaseItem of purchases) {
            const purchase_id = purchaseItem.purchase_id;
            const payments = purchaseItem.payments || [];
            
            // Verificar si hay pagos para procesar
            if (!payments || payments.length === 0) {
                throw new HttpError(`No se proporcionaron pagos para la compra ${purchase_id}`, 400);
            }
            
            // Verificar que la compra exista
            const purchase = await this.model_purchase.findOne(
                { _id: purchase_id, company: company_id },
                { purchase_payments: 1, isArchived: 1 }
            )
            .session(this.session)
            .lean();
            
            if (!purchase) {
                throw new HttpError(`No se encontró la compra especificada: ${purchase_id}`, 400);
            }
            
            if (purchase.isArchived) {
                throw new HttpError(`La compra ${purchase_id} se encuentra archivada, no es posible ingresar pagos`, 400);
            }
            
            // Preparar los pagos con el formato correcto
            const preparedPayments = payments.map(payment => ({
                ...payment,
                purchase_id,
                ref_model: "Purchase",
                company: company_id,
                registered_by: {
                    _id: user?._id,
                    name: user?.full_name
                }
            }));
            
            // Validar los pagos
            const validatedPayments = validatePayment.validate(preparedPayments);
            
            // Guardar los pagos validados
            allPayments.push(...validatedPayments);
            
            // Guardar la información de la compra para actualizarla después
            purchaseMap.set(purchase_id, {
                purchase,
                payments: validatedPayments
            });
            
            // Preparar operaciones de movimientos financieros
            for (const payment of payments) {
                movementOperations.push({
                    purchase_id,
                    company_id,
                    amount: payment.amount,
                    payment_channel: payment.payment_channel,
                    means_of_payment: payment.means_of_payment,
                    user
                });
            }
        }
        
        // Preparar operaciones de inserción para todos los pagos
        const paymentInsertOps = allPayments.map(payment => ({
            insertOne: {
                document: payment
            }
        }));
        
        // Ejecutar todas las inserciones de pagos en una sola operación
        const paymentResult = await this.model_purchase_payments.bulkWrite(
            paymentInsertOps,
            { session: this.session }
        );
        
        // Obtener los IDs de los pagos insertados
        const insertedIds = Object.values(paymentResult.insertedIds).map(id => id);
        const insertedPayments = await this.model_purchase_payments.find(
            { _id: { $in: insertedIds } },
            null,
            { session: this.session }
        ).lean();
        
        // Agrupar los pagos insertados por compra
        const paymentsByPurchase = new Map();
        insertedPayments.forEach(payment => {
            const purchaseId = payment.purchase_id.toString();
            if (!paymentsByPurchase.has(purchaseId)) {
                paymentsByPurchase.set(purchaseId, []);
            }
            paymentsByPurchase.get(purchaseId).push(payment);
        });
        
        // Preparar operaciones de actualización para las compras
        for (const [purchase_id, info] of purchaseMap.entries()) {
            const { purchase } = info;
            const newPayments = paymentsByPurchase.get(purchase_id) || [];
            const newPaymentIds = newPayments.map(p => p._id);
            
            // Agregar operación de actualización
            purchaseUpdates.push({
                updateOne: {
                    filter: { _id: new mongoose.Types.ObjectId(purchase_id), company: company_id },
                    update: {
                        $push: { purchase_payments: { $each: newPaymentIds } }
                    }
                }
            });
        }
        
        // Ejecutar todas las actualizaciones de compras en una sola operación
        await this.model_purchase.bulkWrite(purchaseUpdates, { session: this.session });
        
        // Registrar todos los movimientos financieros
        for (const movementOp of movementOperations) {
            const purchasePaymentMovement = new this.PurchasePaymentMovement({ 
                session: this.session,
                useExternalSession: true
            });
            
            await purchasePaymentMovement.exec(movementOp);
        }
        
        // Preparar respuesta
        const result = [];
        for (const [purchase_id, info] of purchaseMap.entries()) {
            result.push({
                payments: paymentsByPurchase.get(purchase_id) || []
            });
        }
        
        return result;
    }
};

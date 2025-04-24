const MongoSession = require("../../../classes/MongoSession");
const HttpError = require("../../../classes/HttpError");

module.exports = class PaymentsPurchase extends MongoSession {
    constructor({ session }) {
        super(session);
        this.model_purchase = require('../../../database/models/Purchases');
    }

    /**
     * Procesa pagos para múltiples facturas en una sola operación
     * @param {Object} payload - Datos para procesar los pagos
     * @param {string} payload.company_id - ID de la empresa
     * @param {Array} payload.purchases - Array de objetos con información de facturas y sus pagos
     *                                   Cada objeto debe tener la estructura:
     *                                   {
     *                                     purchase_id: "id_de_la_factura",
     *                                     payments: [
     *                                       {
     *                                         means_of_payment: { _id: "id_del_medio", name: "nombre" },
     *                                         payment_channel: { _id: "id_del_canal", name: "nombre" },
     *                                         amount: 1000
     *                                       }
     *                                     ]
     *                                   }
     * @param {Object} payload.user - Información del usuario que realiza la operación
     * @returns {Object} Resultado de la operación
     */
    async processMultipleInvoicePayments(payload) {
        await this.startTransaction();
        try {
            const { company_id, purchases, user } = payload;

            if (!purchases || !Array.isArray(purchases) || purchases.length === 0) {
                throw new HttpError("No se proporcionaron facturas para procesar", 400);
            }
            
            // Resultados de la operación
            const results = {
                successful: [],
                failed: []
            };
            
            // Primero validamos todas las facturas antes de procesar cualquier pago
            const validatedPurchases = [];
            
            for (const purchase of purchases) {
                const { purchase_id, payments } = purchase;
                
                // Validaciones básicas
                if (!purchase_id) {
                    results.failed.push({
                        purchase_id: "unknown",
                        error: "ID de compra no proporcionado"
                    });
                    continue;
                }
                
                if (!payments || !Array.isArray(payments) || payments.length === 0) {
                    results.failed.push({
                        purchase_id,
                        error: "No se proporcionaron pagos para esta factura"
                    });
                    continue;
                }
                
                // Validar que el ID de compra es válido
                if (!require('mongoose').isValidObjectId(purchase_id)) {
                    results.failed.push({
                        purchase_id,
                        error: `ID de compra inválido: ${purchase_id}`
                    });
                    continue;
                }
                
                // Obtener información de la compra
                const purchaseDoc = await this.model_purchase.findOne({
                    _id: purchase_id,
                    company: company_id,
                    isArchived: false
                })
                .populate({
                    path: 'provider',
                    select: 'name'
                })
                .session(this.session)
                .lean();
                
                if (!purchaseDoc) {
                    results.failed.push({
                        purchase_id,
                        error: `Compra no encontrada o archivada`
                    });
                    continue;
                }
                
                // Validar pagos
                try {
                    // Preparar los pagos con el formato correcto para validación
                    const formattedPayments = this.#formatPayments(payments);
                    
                    // Validar pagos sin procesarlos
                    const ValidatePayment = require('./PaymentsPurchase/ValidatePayment');
                    const validatePayment = new ValidatePayment();
                    
                    // Preparar pagos para validación
                    const paymentsToValidate = formattedPayments.map(payment => ({
                        ...payment,
                        purchase_id,
                        ref_model: "Purchase",
                        company: company_id,
                        registered_by: {
                            _id: user?._id,
                            name: user?.full_name
                        }
                    }));
                    
                    // Validar pagos
                    validatePayment.validate(paymentsToValidate);
                    
                    // Si pasa la validación, añadir a la lista de compras validadas
                    validatedPurchases.push({
                        purchase_id,
                        purchaseDoc,
                        payments,
                        formattedPayments
                    });
                } catch (error) {
                    results.failed.push({
                        purchase_id,
                        error: this.#getErrorMessage(error)
                    });
                }
            }
            
            // Si no hay compras validadas, abortar la transacción
            if (validatedPurchases.length === 0) {
                try {
                    await this.abortTransaction();
                } catch (error) {
                    console.error("Error al abortar transacción:", error);
                    // No propagar este error, solo registrarlo
                }
                const response = this.#prepareResponse(results);
                return response;
            }
            
            // Si hay compras validadas, procesar todas las compras validadas
            let hasProcessingError = false;
            let processingError = null;
            
            for (const { purchase_id, purchaseDoc, payments, formattedPayments } of validatedPurchases) {
                try {
                    // Procesar el pago usando EnterPayment
                    const result = await this.#processPayment({
                        purchase_id,
                        company_id,
                        payments: formattedPayments,
                        user
                    });
                    
                    // Registrar los movimientos financieros
                    await this.#registerFinancialMovements({
                        purchase_id,
                        company_id,
                        payments,
                        user
                    });
                    
                    // Registrar éxito
                    results.successful.push({
                        purchase_id,
                        invoice_number: purchaseDoc.invoice_number || null,
                        provider: {
                            provider_id: purchaseDoc.provider._id,
                            provider_name: purchaseDoc.provider.name
                        },
                        total_paid: payments.reduce((sum, payment) => sum + payment.amount, 0),
                        result
                    });
                } catch (error) {
                    // Registrar el error pero continuar con el bucle
                    console.error(`Error al procesar factura ${purchase_id}:`, error);
                    results.failed.push({
                        purchase_id,
                        error: this.#getErrorMessage(error)
                    });
                    hasProcessingError = true;
                    processingError = error;
                }
            }
            
            // Si hubo algún error durante el procesamiento, abortar toda la transacción
            if (hasProcessingError) {
                await this.abortTransaction();
                return {
                    success: false,
                    message: "Error al procesar los pagos",
                    successful: results.successful,
                    failed: results.failed
                };
            }
            
            // Preparar respuesta
            const response = this.#prepareResponse(results);
            
            // Finalizar transacción
            try {
                await this.commitTransaction();
            } catch (error) {
                console.error("Error al confirmar transacción:", error);
                // No propagar este error, solo registrarlo
            }
            return response;
        } catch (error) {
            try {
                await this.abortTransaction();
            } catch (abortError) {
                console.error("Error al abortar transacción:", abortError);
                // No propagar este error, solo registrarlo
            }
            
            // Preparar un mensaje de error amigable
            const errorMessage = this.#getErrorMessage(error);
            return {
                success: false,
                message: "Error al procesar los pagos",
                error: errorMessage,
                successful: [],
                failed: []
            };
        } finally {
            await this.endSession();
        }
    }
    
    /**
     * Formatea los pagos para que tengan la estructura correcta
     * @private
     */
    #formatPayments(payments) {
        return payments.map(payment => {
            
            const means_of_payment = payment.means_of_payment && typeof payment.means_of_payment === 'object' 
                ? { _id: payment.means_of_payment._id.toString(), name: payment.means_of_payment.name }
                : { _id: payment.means_of_payment.toString(), name: "" };
            
            const payment_channel = payment.payment_channel && typeof payment.payment_channel === 'object'
                ? { _id: payment.payment_channel._id.toString(), name: payment.payment_channel.name }
                : { _id: payment.payment_channel.toString(), name: "" };
                
            return {
                amount: payment.amount,
                means_of_payment,
                payment_channel
            };
        });
    }
    
    /**
     * Procesa el pago usando EnterPayment
     * @private
     */
    async #processPayment({ purchase_id, company_id, payments, user }) {
        const EnterPayment = require('./PaymentsPurchase/EnterPayment');
        const enterPayment = new EnterPayment({
            session: this.session,
            purchase_id,
            company_id
        });
        
        return await enterPayment.exec({
            purchase_id,
            company_id,
            payments,
            user
        });
    }
    
    /**
     * Registra los movimientos financieros para los pagos
     * @private
     */
    async #registerFinancialMovements({ purchase_id, company_id, payments, user }) {
        const PurchasePaymentMovement = require('../../FinancialManagementController/classes/Movements/classes/PurchasePaymentMovement');
        
        for (const payment of payments) {
            // Preparar el medio de pago en el formato que espera PurchasePaymentMovement
            const means_of_payment = payment.means_of_payment && typeof payment.means_of_payment === 'object' 
                ? { _id: payment.means_of_payment._id.toString(), name: payment.means_of_payment.name }
                : { _id: payment.means_of_payment.toString(), name: "" };
                
            // Preparar el canal de pago en el formato que espera PurchasePaymentMovement
            const payment_channel = payment.payment_channel && typeof payment.payment_channel === 'object'
                ? { _id: payment.payment_channel._id.toString(), name: payment.payment_channel.name }
                : { _id: payment.payment_channel.toString(), name: "" };
            
            const purchasePaymentMovement = new PurchasePaymentMovement({ session: this.session });
            await purchasePaymentMovement.exec({
                purchase_id,
                company_id,
                amount: payment.amount,
                payment_channel,
                means_of_payment,
                user
            });
        }
    }
    
    /**
     * Obtiene un mensaje de error más amigable
     * @private
     */
    #getErrorMessage(error) {
        let errorMessage = error.message;
        
        // Si es un error de validación de Zod, obtener los mensajes específicos
        if (error.code === 'VALIDATION_ERROR' && error.message.includes(',')) {
            // Tomar solo el primer mensaje de error para simplificar
            errorMessage = error.message.split(',')[0].trim();
        }
        
        return errorMessage;
    }
    
    /**
     * Prepara la respuesta final
     * @private
     */
    #prepareResponse(results) {
        const hasSuccessful = results.successful.length > 0;
        const hasFailed = results.failed.length > 0;
        
        let success = true;
        let message = 'Proceso de pagos para múltiples facturas completado';
        
        // Si todas las facturas fallaron, considerar como error
        if (!hasSuccessful && hasFailed) {
            success = false;
            message = 'No se pudo procesar ningún pago';
        }
        // Si algunas tuvieron éxito y otras fallaron
        else if (hasSuccessful && hasFailed) {
            message = 'Algunos pagos se procesaron correctamente, otros fallaron';
        }
        
        // Solo retornar successful y failed en el payload
        return {
            success,
            message,
            successful: results.successful,
            failed: results.failed
        };
    }
}

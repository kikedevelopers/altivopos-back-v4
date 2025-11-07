module.exports = class Retail {
    constructor(){}

    static #mongoose = require('mongoose');
    static #HttpError = require('../../../../classes/HttpError');
    static #Validation = require('../../../../classes/Validation');

    static async saveOrder(payload){
        try {
            const session = await require('mongoose').startSession();
            const SaveOrder = require('./Order/SaveOrder');
            const saveOrder = new SaveOrder({ session });
            return await saveOrder.exec(payload);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Cierra una orden de venta, procesa pagos, facturación electrónica y/o crédito según se requiera
     * @param {Object} payload - Datos para cerrar la orden
     * @returns {Promise<Object>} - Factura completa y actualizada
     */
    static async closeOrder(payload){
        // Iniciar una transacción única para toda la operación
        const session = await Retail.#mongoose.startSession();
        await session.startTransaction();
        
        try {
            // Desestructurar y validar parámetros de entrada temprano
            const { 
                order_id, 
                company_id, 
                amount = 0, 
                generate_electronic_invoice = false, 
                apidian_token, 
                is_credit = false, 
                expiration_date,
                observations = "",
                discount = 0,
                discount_type = "amount",
                ...data 
            } = (payload || {});
            
            // Validaciones previas - evitar operaciones innecesarias
            if (!order_id || !company_id) {
                throw new Retail.#HttpError('Identificadores inválidos', 400, 'INVALID_IDS');
            }
            
            // Validar que la cantidad sea un número válido si se va a realizar un pago
            if (amount !== 0 && !Retail.#Validation.isNumber(amount)) {
                throw new Retail.#HttpError('El monto debe ser un valor numérico', 400, 'INVALID_AMOUNT');
            }
            
            // Cerrar la orden en una operación atómica
            const CloseOrder = require('./Order/CloseOrder');
            const closeOrder = new CloseOrder({ session, enable_session_usage: false });
            const remission = await closeOrder.exec({ order_id, company_id, observations, discount, discount_type });
            
            // Mantener registro de operaciones realizadas para garantizar respuesta completa
            const operations = {
                payment_processed: false,
                electronic_invoice_generated: false,
                credit_assigned: false
            };
            
            // Verificar si es necesario procesar pagos
            const can_process_payments = (remission.invoice_type === "remission") && (amount > 0) && (is_credit === false);
            
            // Procesar pagos si es necesario
            if (can_process_payments) {
                const Movement = require('../../../MovementsController/classes');
                const movement = new Movement({ session, enable_transaction: false });
                await movement.registerPayment({...data, amount, invoice_id: order_id, company_id});
                operations.payment_processed = true;
            }
            
            // Obtener la remisión con datos actualizados después del pago si se procesó
            const Remission = require('./Remission');
            let invoice = await Remission.getOne({ company_id, remission_id: order_id }, { session });
            
            // Procesar factura electrónica si se requiere
            if ((generate_electronic_invoice === true) && invoice?._id && (is_credit === false)) { 
                const electronicBilling = require('../../classes/ElectronicBilling');
                const electronic_invoice_data = await electronicBilling.ElectronicSaleInvoice({...invoice, apidian_token});
                await Remission.updateElectronicInvoiceData({ 
                    invoice_id: invoice._id, 
                    company_id, 
                    ...(electronic_invoice_data || {}) 
                }, { session });
                
                operations.electronic_invoice_generated = true;
            }
            
            // Procesar crédito si se requiere
            if (invoice?._id && (is_credit === true)) {
                // Validar fecha de expiración temprano
                if (!expiration_date) {
                    throw new Retail.#HttpError('La fecha de vencimiento es requerida para Ventas a crédito', 400, 'MISSING_EXPIRATION_DATE');
                }
                
                await Remission.assignCreditDueDate({ 
                    invoice_id: invoice._id, 
                    company_id, 
                    expiration_date, 
                    ...(data || {}) 
                }, { session });
                
                operations.credit_assigned = true;
            }

            // Confirmar la transacción
            await session.commitTransaction();

            // Obtener la versión más actualizada de la factura antes de cerrar la sesión
            // para asegurar que incluye todos los cambios realizados
            const finalInvoice = await Remission.getOne({ 
                company_id, 
                remission_id: order_id
            }, { session });

            await session.endSession();

            if (!finalInvoice || !finalInvoice._id) {
                throw new Retail.#HttpError('No se pudo obtener la factura actualizada', 500, 'INVOICE_NOT_FOUND');
            }

            return finalInvoice

        } catch (error) {
            // Abortar la transacción en caso de error
            if (session.inTransaction()) {
                await session.abortTransaction();
            }
            await session.endSession();
            throw error;
        }
    }

    static async archiveOrder(payload) {
        try {
            const ArchiveOrder = require('./Order/ArchiveOrder')
            const archiveOrder = new ArchiveOrder()
            return await archiveOrder.exec(payload)
        } catch (error) {
            throw error
        }
    }
    static async getOrder(payload) {
        try {
            const Order = require('./Order')
            return await Order.getOrder(payload)
        } catch (error) {
            throw error
        }
    }
}
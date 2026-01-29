module.exports = class Retail {
    constructor() { }

    static #mongoose = require('mongoose');
    static #HttpError = require('../../../../classes/HttpError');
    static #Validation = require('../../../../classes/Validation');

    static async saveOrder(payload) {
        try {
            const session = await require('mongoose').startSession();
            const SaveOrder = require('./Order/SaveOrder');
            const saveOrder = new SaveOrder({ session });
            return await saveOrder.exec(payload);
        } catch (error) {
            throw error;
        }
    }

    static async saveQuote(payload) {
        try {
            const session = await require('mongoose').startSession();
            const SaveQuote = require('./Quote/SaveQuote');
            const saveQuote = new SaveQuote({ session });
            return await saveQuote.exec(payload);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Cierra una orden de venta, procesa pagos, facturación electrónica y/o crédito según se requiera
     * @param {Object} payload - Datos para cerrar la orden
     * @returns {Promise<Object>} - Factura completa y actualizada
     */
    static async closeOrder(payload) {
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

            // VALIDAR LÍMITE DE CRÉDITO ANTES DE CONVERTIR A REMISIÓN
            // Si es crédito, validar que el cliente no exceda su límite antes de hacer cualquier cambio
            if (is_credit === true) {
                if (!expiration_date) {
                    throw new Retail.#HttpError('La fecha de vencimiento es requerida para Ventas a crédito', 400, 'MISSING_EXPIRATION_DATE');
                }

                // Obtener la orden para validar el crédito
                const InvoiceModel = require('../../../../database/models/Invoices');
                const order = await InvoiceModel.findOne({
                    _id: Retail.#Validation.oid(order_id),
                    company: Retail.#Validation.oid(company_id),
                    invoice_type: "order",
                    isArchived: false
                })
                    .populate({ path: 'customer' })
                    .lean()
                    .session(session);

                if (!order) {
                    throw new Retail.#HttpError('Pedido no encontrado.', 404, 'ORDER_NOT_FOUND');
                }

                // Calcular el balance con descuento aplicado
                let orderBalance = order.total || order.subtotal || 0;
                if (discount > 0) {
                    if (discount_type === "percentage") {
                        orderBalance = orderBalance - (orderBalance * (discount / 100));
                    } else {
                        orderBalance = orderBalance - discount;
                    }
                }

                const customer = order.customer;
                const branch = (data || {})?.branch;

                // Obtener configuración de la empresa para validación de crédito
                const CompanyConfig = require('../../../../database/models/CompanyConfig');
                const companyConfig = await CompanyConfig.findOne({ company: company_id })
                    .select({ enforce_customer_credit: 1 })
                    .lean();
                const enforceCustomerCredit = companyConfig?.enforce_customer_credit !== false;

                // Validar crédito si no hay sucursal y se requiere cliente
                if (!branch && !customer?._id) {
                    throw new Retail.#HttpError(
                        'La factura debe tener un cliente o una sucursal asignada para poder convertir a crédito.',
                        400,
                        'CUSTOMER_REQUIRED'
                    );
                }

                // Validaciones de crédito por cliente
                if (enforceCustomerCredit && customer?._id) {
                    if (!customer.has_credit_enabled) {
                        throw new Retail.#HttpError(
                            'El cliente seleccionado no tiene crédito habilitado.',
                            400,
                            'CUSTOMER_CREDIT_DISABLED'
                        );
                    }

                    // Calcular la deuda real del cliente desde las facturas a crédito pendientes
                    const creditInvoices = await InvoiceModel.aggregate([
                        {
                            $match: {
                                customer: customer._id,
                                company: Retail.#Validation.oid(company_id),
                                invoice_type: 'remission',
                                'credit_info.is_credit': true,
                                isArchived: false,
                                balance: { $gt: 0 }
                            }
                        },
                        {
                            $group: {
                                _id: null,
                                total_pending: { $sum: '$balance' }
                            }
                        }
                    ]).session(session);

                    const currentDebt = creditInvoices[0]?.total_pending || 0;
                    const newDebt = currentDebt + orderBalance;
                    const creditLimit = customer.credit_limit || 0;

                    if (newDebt > creditLimit) {
                        throw new Retail.#HttpError(
                            `El cliente excedería su límite de crédito. Límite: $${creditLimit.toLocaleString()}, Deuda actual: $${currentDebt.toLocaleString()}, Nueva deuda: $${newDebt.toLocaleString()}`,
                            400,
                            'CREDIT_LIMIT_EXCEEDED'
                        );
                    }
                }
            }

            // Cerrar la orden en una operación atómica (solo si las validaciones pasaron)
            const CloseOrder = require('./Order/CloseOrder');
            const closeOrder = new CloseOrder({ session, enable_session_usage: false });
            const remission = await closeOrder.exec({ order_id, company_id, observations, discount, discount_type, branch: (data || {})?.branch });

            // IMPORTANTE: Confirmar la transacción inmediatamente para que la remisión
            // sea visible para otros procesos que no usan la misma sesión (pagos)
            if (session.inTransaction()) {
                await session.commitTransaction();
            }
            await session.endSession();

            // Mantener registro de operaciones realizadas para garantizar respuesta completa
            const operations = {
                payment_processed: false,
                electronic_invoice_generated: false,
                credit_assigned: false
            };

            // Preparar banderas de pago
            const payments = Array.isArray((data || {}).payments) ? data.payments : []
            console.log(payments)
            const can_process_single = (remission.invoice_type === "remission") && (amount > 0) && (is_credit === false) && (payments.length === 0);
            const can_process_multi = (remission.invoice_type === "remission") && (payments.length > 0) && (is_credit === false);

            // Procesar pago único (compatibilidad anterior)
            if (can_process_single) {
                const Movement = require('../../../MovementsController/classes');
                // La sesión fue confirmada y cerrada; ejecutar sin session
                const movement = new Movement({ enable_transaction: false });
                await movement.registerPaymentPosInvoice({ ...data, amount, invoice_id: order_id, company_id });
                operations.payment_processed = true;
            }

            // Procesar múltiples pagos
            if (can_process_multi) {
                const Movement = require('../../../MovementsController/classes');
                const movement = new Movement({ enable_transaction: false });
                for (const p of payments) {
                    const { means_of_payment, payment_channel, amount: p_amount } = (p || {})
                    if (p_amount && p_amount > 0 && means_of_payment) {
                        await movement.registerPaymentPosInvoice({
                            means_of_payment,
                            payment_channel,
                            amount: Number(p_amount),
                            invoice_id: order_id,
                            company_id,
                            user: data?.user,
                        })
                    }
                }
                operations.payment_processed = true;
            }

            // Obtener la remisión con datos actualizados después del pago si se procesó
            const Remission = require('./Remission');
            let invoice = await Remission.getOne({ company_id, remission_id: order_id }, {});

            // Procesar factura electrónica si se requiere
            if ((generate_electronic_invoice === true) && invoice?._id && (is_credit === false)) {
                const electronicBilling = require('../../classes/ElectronicBilling');
                const electronic_invoice_data = await electronicBilling.ElectronicSaleInvoice({ ...invoice, apidian_token });
                await Remission.updateElectronicInvoiceData({
                    invoice_id: invoice._id,
                    company_id,
                    ...(electronic_invoice_data || {})
                });

                operations.electronic_invoice_generated = true;
            }

            // Procesar crédito si se requiere (la validación de límite ya se hizo antes de convertir a remisión)
            if (invoice?._id && (is_credit === true)) {
                await Remission.assignCreditDueDate({
                    invoice_id: invoice._id,
                    company_id,
                    expiration_date,
                    ...(data || {})
                });

                operations.credit_assigned = true;
            }

            // Obtener la versión más actualizada de la factura antes de cerrar la sesión
            // para asegurar que incluye todos los cambios realizados
            const finalInvoice = await Remission.getOne({
                company_id,
                remission_id: order_id
            }, {});

            if (!finalInvoice || !finalInvoice._id) {
                throw new Retail.#HttpError('No se pudo obtener la factura actualizada', 500, 'INVOICE_NOT_FOUND');
            }

            return finalInvoice

        } catch (error) {
            // Abortar la transacción en caso de error (si sigue activa)
            try { if (session.inTransaction()) { await session.abortTransaction(); } } catch (_) { }
            try { await session.endSession(); } catch (_) { }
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

    static async getQuote(payload) {
        try {
            const Quote = require('./Quote')
            return await Quote.getQuote(payload)
        } catch (error) {
            throw error
        }
    }

    static async convertQuoteToOrder(payload) {
        try {
            const Quote = require('./Quote')
            const quote = new Quote({ enable_session_usage: true })
            return await quote.convertToOrder(payload)
        } catch (error) {
            throw error
        }
    }
}
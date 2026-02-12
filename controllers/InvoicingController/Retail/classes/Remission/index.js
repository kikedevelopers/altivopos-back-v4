module.exports = class Remission {
    #session;
    #enable_session_usage;

    constructor(props) {
        const { session, enable_session_usage = true } = (props || {});
        this.#session = session;
        this.#enable_session_usage = enable_session_usage;
    }

    /**
     * Obtiene una remisión por su ID
     * @param {Object} payload - Datos para buscar la remisión
     * @param {Object} config - Configuración adicional
     * @returns {Promise<Object>} - Remisión encontrada
     */
    static async getOne(payload, config) {
        const { session } = (config || {});
        const FindRemissions = require('./FindRemissions');
        const findRemissions = new FindRemissions({ session });
        return await findRemissions.one(payload);
    }

    /**
     * Actualiza los datos de factura electrónica
     * @param {Object} payload - Datos para actualizar
     * @param {Object} config - Configuración adicional
     * @returns {Promise<Object>} - Resultado de la actualización
     */
    static async updateElectronicInvoiceData(payload, config) {
        try {
            const { session } = (config || {});
            const UpdateElectronicInvoiceData = require('./UpdateElectronicInvoiceData');
            const updateElectronicInvoiceData = new UpdateElectronicInvoiceData({ session });
            return await updateElectronicInvoiceData.exec(payload);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Asigna fecha de vencimiento para crédito
     * @param {Object} payload - Datos para asignar crédito
     * @param {Object} config - Configuración adicional
     * @returns {Promise<boolean>} - Resultado de la operación
     */
    static async assignCreditDueDate(payload, config) {
        const dayjs = require('dayjs');
        const Validation = require('../../../../../classes/Validation');
        const HttpError = require('../../../../../classes/HttpError');
        const Invoices = require('../../../../../database/models/Invoices');
        const CreditInfoValidate = require('./CreditInfoValidate');

        try {
            const { session } = (config || {});
            let { invoice_id, company_id, expiration_date, user } = (payload || {});

            // Validaciones tempranas para evitar operaciones innecesarias
            if (!invoice_id || !company_id || !expiration_date) {
                throw new HttpError('Datos incompletos para asignar fecha de vencimiento', 400, 'INCOMPLETE_DATA');
            }

            // Validar IDs
            invoice_id = Validation.oid(invoice_id, 'El identificador de la factura no es válido.');
            company_id = Validation.oid(company_id, 'El identificador del negocio no es válido.');

            // Consulta directa a la BD (sin Redis cache) para obtener datos frescos
            // Esto evita que una versión cacheada con "CONSUMIDOR FINAL" (sin _id)
            // impida la actualización del balance del cliente
            const details = await Invoices.findOne({
                _id: invoice_id,
                company: company_id,
                invoice_type: 'remission'
            })
                .populate({ path: 'customer', select: { _id: 1, name: 1, has_credit_enabled: 1, credit_limit: 1, balance: 1 } })
                .populate({ path: 'invoice_payments', match: { isArchived: false }, select: { amount: 1, isArchived: 1 } })
                .select({ _id: 1, balance: 1, total: 1, customer: 1, branch: 1, invoice_payments: 1 })
                .lean();

            if (!details?._id) {
                throw new HttpError('No se encontró una factura válida.', 404, 'INVOICE_NOT_FOUND');
            }

            // Verificar si es elegible para crédito
            const { invoice_payments: payments = [], balance = 0, total = 0, customer, branch } = (details || {});

            const hasValidBranch = (() => {
                if (!branch) return false;
                if (branch?._id) return true;
                // branch puede venir como ObjectId (string/oid) y no como objeto poblado
                try {
                    const mongoose = require('mongoose');
                    return mongoose.isValidObjectId(branch);
                } catch (_) {
                    return false;
                }
            })();

            // Calcular total de pagos con reduce optimizado
            const totalize_payments = payments.reduce((acc, payment) => {
                return payment?.isArchived ? acc : acc + (payment?.amount || 0);
            }, 0);

            // Validar si ya está pagada completamente
            if (balance === 0 || totalize_payments >= total) {
                throw new HttpError(
                    'Esta factura ya cuenta con pago/s por el monto total, no es posible convertir en crédito.',
                    400,
                    'INVOICE_FULLY_PAID'
                );
            }

            // Validar que la factura tenga un cliente o una sucursal asignada
            if (!customer?._id && !hasValidBranch) {
                throw new HttpError(
                    'La factura debe tener un cliente o una sucursal asignada para poder convertir a crédito.',
                    400,
                    'CUSTOMER_REQUIRED'
                );
            }

            // Determinar si se debe aplicar validación estricta de crédito por cliente
            const CompanyConfig = require('../../../../../database/models/CompanyConfig');
            const companyConfig = await CompanyConfig.findOne({ company: company_id })
                .select({ enforce_customer_credit: 1 })
                .lean();
            const enforceCustomerCredit = companyConfig?.enforce_customer_credit !== false; // por defecto true

            // Validaciones de crédito por cliente (solo si enforceCustomerCredit === true y existe customer)
            if (enforceCustomerCredit && customer?._id) {
                // Validar que el cliente tenga crédito habilitado
                if (!customer.has_credit_enabled) {
                    throw new HttpError(
                        'El cliente seleccionado no tiene crédito habilitado.',
                        400,
                        'CUSTOMER_CREDIT_DISABLED'
                    );
                }

                // Calcular la deuda real del cliente desde las facturas a crédito pendientes
                // Esto es más confiable que usar customer.balance que puede estar desincronizado
                const creditInvoices = await Invoices.aggregate([
                    {
                        $match: {
                            customer: customer._id,
                            company: company_id,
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
                ]);
                
                const currentDebt = creditInvoices[0]?.total_pending || 0;
                const newDebt = currentDebt + balance; // balance es el monto pendiente de la factura
                const creditLimit = customer.credit_limit || 0;

                if (newDebt > creditLimit) {
                    throw new HttpError(
                        `El cliente excedería su límite de crédito. Límite: $${creditLimit.toLocaleString()}, Deuda actual: $${currentDebt.toLocaleString()}, Nueva deuda: $${newDebt.toLocaleString()}`,
                        400,
                        'CREDIT_LIMIT_EXCEEDED'
                    );
                }
            }

            // Validar formato de fecha - Ahora acepta formato DD-MM-YYYY
            const isValidFormatDate = dayjs(expiration_date, ['DD-MM-YYYY', 'YYYY-MM-DD']).isValid();
            if (!isValidFormatDate) {
                throw new HttpError(
                    'La fecha de vencimiento no tiene un formato válido. Use DD-MM-YYYY.',
                    400,
                    'INVALID_DATE_FORMAT'
                );
            }

            // Usar el formato correcto para parsear la fecha
            const date = dayjs(expiration_date, ['DD-MM-YYYY', 'YYYY-MM-DD']);

            // Validar que la fecha sea futura
            const isValidDateRange = date.isAfter(dayjs().subtract(1, 'day'), 'day');
            if (!isValidDateRange) {
                throw new HttpError(
                    'El rango de fecha de vencimiento para un crédito no debe ser inferior al día actual.',
                    400,
                    'INVALID_DATE_RANGE'
                );
            }
            // Validar estructura de datos de crédito
            const credit_info = CreditInfoValidate.exec({
                expiration_date: date.toISOString(),
                user,
                company_id
            });

            // Actualizar la factura con operador atómico para mejorar rendimiento
            const invoiceUpdateQuery = Invoices.updateOne(
                { _id: invoice_id, company: company_id },
                { $set: { credit_info } }
            );
            if (session) invoiceUpdateQuery.session(session);
            const update_result = await invoiceUpdateQuery.lean();

            // Invalidar caché de Redis para esta factura
            const Redis = require('../../../../../classes/Redis');
            await Redis.delete(`invoice_data_${company_id}:${invoice_id}`);

            // Actualizar el balance del cliente (aumentar su deuda) solo si existe customer
            if (customer?._id) {
                const Customer = require('../../../../../database/models/Customer');
                const customerUpdateQuery = Customer.updateOne(
                    { _id: customer._id, company: company_id },
                    { 
                        $inc: { 
                            balance: balance // Incrementar la deuda del cliente por el monto pendiente
                        }
                    }
                );
                if (session) customerUpdateQuery.session(session);
                const customerUpdateResult = await customerUpdateQuery.lean();
                console.log(`[assignCreditDueDate] Balance del cliente ${customer._id} incrementado en ${balance}. Matched: ${customerUpdateResult?.matchedCount}, Modified: ${customerUpdateResult?.modifiedCount}`);
                
                // Invalidar caché de clientes para que el frontend obtenga datos actualizados
                await Redis.delete(`${company_id}:pos_customers`);
            } else {
                console.warn(`[assignCreditDueDate] No se encontró customer._id para la factura ${invoice_id}. Customer:`, customer);
            }

            return ((update_result?.modifiedCount === 1) && (update_result?.matchedCount === 1));
        } catch (error) {
            throw error;
        }
    }
}
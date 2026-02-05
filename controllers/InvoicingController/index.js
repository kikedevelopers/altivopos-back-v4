const Invoicing = require('./classes/Invoicing')


module.exports = {
    invoiceDetails: async (payload) => {
        try {
            return await Invoicing.invoiceDetails(payload)
        } catch (error) {
            throw error
        }
    },
    creditNoteDetails: async (payload) => {
        try {
            return await Invoicing.creditNoteDetails(payload)
        } catch (error) {
            throw error
        }
    },
    salesReport: async (payload) => {
        try {
            return await Invoicing.salesReport(payload)
        } catch (error) {
            throw error
        }
    },
    creditReport: async (payload) => {
        try {
            return await Invoicing.creditReport(payload)
        } catch (error) {
            throw error
        }
    },
    branchCreditReport: async (payload) => {
        try {
            return await Invoicing.branchCreditReport(payload)
        } catch (error) {
            throw error
        }
    },
    branchCashReport: async (payload) => {
        try {
            return await Invoicing.branchCashReport(payload)
        } catch (error) {
            throw error
        }
    },
    creditNoteReport: async (payload) => {
        try {
            return await Invoicing.creditNoteReport(payload)
        } catch (error) {
            throw error
        }
    },
    companyInfo: async (payload) => {
        const Company = require('../../database/models/Company')
        const CompanyConfig = require('../../database/models/CompanyConfig')
        const Validation = require('../../classes/Validation')
        const HttpError = require('../../classes/HttpError')
        try {
            const { company_id } = (payload || {})
            const company_oid = Validation.oid(company_id, "El identificador del negocio no es válido.")
            const company = await Company.findOne({ _id: company_oid })
                .select({ _id: 0, updatedAt: 0, apidian_token: 0 })
                .lean()

            if (!company) throw new HttpError("No se encontró el negocio.", 404)

            const company_config = await CompanyConfig.findOne({ company: company_oid })
                .select({ _id: 0, updatedAt: 0, company: 0 })
                .populate({
                    path: 'pos',
                    select: { _id: 0 }
                })
                .lean()

            if (!company_config) throw new HttpError("No se encontró la configuración del negocio.", 404)

            return {
                ...company,
                settings: { ...company_config }
            }
        } catch (error) {
            throw error
        }
    },
    posUserInfo: async (payload) => {
        const Users = require('../../database/models/Users')
        const Employees = require('../../database/models/Employees')
        const Validation = require('../../classes/Validation')
        const HttpError = require('../../classes/HttpError')

        try {
            const { user_id, is_employee } = (payload || {})
            const user_oid = Validation.oid(user_id, "El identificador del usuario no es válido.")

            // Determinar en qué colección buscar según el tipo de usuario
            let user = null;

            // Si sabemos explícitamente que es un empleado
            if (is_employee) {
                user = await Employees.findOne({ _id: user_oid })
                    .select({ createdAt: 0, updatedAt: 0, password: 0 })
                    .lean()
            } else {
                // Primero intentamos buscar en usuarios regulares
                user = await Users.findOne({ _id: user_oid })
                    .select({ createdAt: 0, updatedAt: 0, company: 0, password: 0 })
                    .lean()

                // Si no encontramos, buscamos en empleados
                if (!user) {
                    user = await Employees.findOne({ _id: user_oid })
                        .select({ createdAt: 0, updatedAt: 0, password: 0 })
                        .lean()
                }
            }

            if (!user) throw new HttpError("No se encontró el usuario.", 404)

            // Asegurarse de que el nombre completo esté formateado correctamente
            user.full_name = `${user.name} ${(user?.last_name || "")}`

            return {
                ...user,
                is_employee: is_employee || false
            }
        } catch (error) {
            console.error('Error en posUserInfo:', error)
            throw error
        }
    },
    posProducts: async (payload) => {
        const Product = require("../../controllers/ProductController/classes/Product");
        const Validation = require("../../classes/Validation");
        try {
            const { company_id } = (payload || {})
            const company_oid = Validation.oid(company_id, "El identificador del negocio no es válido.")
            const product = new Product()
            const products = await product.pos({
                company_id: company_oid,
            })
            return products
        } catch (error) {
            throw error
        }
    },
    posCustomers: async (payload) => {
        const Customer = require("../../database/models/Customer")
        const Validation = require("../../classes/Validation")
        try {
            const { company_id } = (payload || {})
            const company_oid = Validation.oid(company_id, "El identificador del negocio no es válido.")
            const customers = await Customer.find({
                company: company_oid,
                isArchived: false
            })
                .lean()
            return customers
        } catch (error) {
            throw error
        }
    },
    posTables: async (payload) => {
        const Table = require("../../database/models/Tables")
        const Invoice = require("../../database/models/Invoices")
        const Validation = require("../../classes/Validation")
        const dayjs = require('dayjs')
        try {


            const { company_id } = (payload || {})
            const company_oid = Validation.oid(company_id, "El identificador del negocio no es válido.")

            const Tables = require("./Restaurant/classes/Tables")
            await Tables.syncTableState({ company_id })

            const activeOrders = await Invoice.find({
                company: company_oid,
                isArchived: false,
                invoice_type: "order",
                createdAt: {
                    $gte: dayjs().startOf('day').toDate(),
                    $lte: dayjs().endOf('day').toDate()
                }

            }).sort({ createdAt: -1 }).select({ _id: 1, table: 1, total: 1 }).lean()
            const tables = await Table.find({
                company: company_oid,
                isArchived: false
            })
                .populate({
                    path: 'table_category',
                    select: { _id: 0, company: 0, created_by: 0, isArchived: 0, createdAt: 0, updatedAt: 0 }
                })
                .select({ createdAt: 0, updatedAt: 0, company: 0, isArchived: 0, created_by: 0 })
                .lean()


            // Crear mapa de órdenes por mesa
            const tableOrderMap = {};
            activeOrders.forEach(order => {
                if (order.table) {
                    tableOrderMap[order.table.toString()] = {
                        orderId: order._id.toString(),
                        total: order.total || 0
                    };
                }
            });

            // Añadir información de orden y estado a cada mesa
            const tablesWithOrderInfo = tables.map(table => {
                const tableId = table._id.toString();
                const orderInfo = tableOrderMap[tableId];
                const orderId = orderInfo ? orderInfo.orderId : null;
                const amount = orderInfo ? orderInfo.total : 0;

                return {
                    ...table,
                    order_id: orderId || null,
                    state: orderId ? "busy" : (table.state === "busy" ? "busy" : "free"),
                    amount: amount || 0,
                };
            });

            return tablesWithOrderInfo;
        } catch (error) {
            throw error
        }

    },
    processPayment: async (payload) => {
        const Invoice = require("../../database/models/Invoices")
        const {
            order_id,
            company_id,
            amount = 0,
            ...data
        } = (payload || {});

        try {
            // Validar que order_id existe
            if (!order_id) {
                throw new Error("El ID de la factura es requerido");
            }

            const remission = await Invoice.findOne({ _id: order_id, company: company_id })
                .select({ invoice_type: 1, isArchived: 1, credit_info: 1 })
                .lean()

            const operations = {
                payment_processed: false,
                electronic_invoice_generated: false,
                credit_assigned: false
            };

            // Verificar si es necesario procesar pagos
            const can_process_payments = remission &&
                (remission.invoice_type === "remission") &&
                (amount > 0) &&
                (remission.isArchived === false) &&
                (remission.credit_info && remission.credit_info.is_credit === true);

            if (can_process_payments) {
                const Movement = require('../MovementsController/classes');
                // Corregir: No se está pasando la variable session
                const movement = new Movement({ enable_transaction: false });

                await movement.registerPaymentPosInvoice({ ...data, amount, invoice_id: order_id, company_id });

                operations.payment_processed = true;
                operations.credit_assigned = true;
            } else {
                console.log("ProcessPayment - No se cumplieron las condiciones para procesar el pago");
            }

            console.log("ProcessPayment - Resultado final:", operations);
            return operations.payment_processed;
        } catch (error) {
            console.error("ProcessPayment - Error:", error.message);
            throw error;
        }
    },
    processMultipleInvoicePayments: async (payload) => {
        try {
            const { company_id, user, invoices = [] } = (payload || {})
            if (!Array.isArray(invoices) || invoices.length === 0) {
                throw new Error('No se proporcionaron facturas para procesar')
            }
            const Movement = require('../MovementsController/classes');
            const movement = new Movement({ enable_transaction: false });
            const successful = []
            const failed = []
            for (const inv of invoices) {
                const invoice_id = inv?.invoice_id
                const payments = Array.isArray(inv?.payments) ? inv.payments : []
                if (!invoice_id || payments.length === 0) {
                    failed.push({ invoice_id, error: 'Factura o pagos inválidos' })
                    continue
                }
                for (const p of payments) {
                    try {
                        const { means_of_payment, payment_channel, amount } = (p || {})
                        await movement.registerPaymentPosInvoice({
                            means_of_payment,
                            payment_channel,
                            amount,
                            invoice_id,
                            company_id,
                            user,
                        })
                        successful.push({ invoice_id, amount })
                    } catch (err) {
                        failed.push({ invoice_id, error: err?.message || 'Error al registrar el pago' })
                    }
                }
            }
            return { success: failed.length === 0, successful, failed }
        } catch (error) {
            throw error
        }
    },
    customerCreditSummary: async (payload) => {
        try {
            return await Invoicing.customerCreditSummary(payload)
        } catch (error) {
            throw error
        }
    },
    customerPurchaseReport: async (payload) => {
        try {
            return await Invoicing.customerPurchaseReport(payload)
        } catch (error) {
            throw error
        }
    },
    customerPurchaseDetail: async (payload) => {
        try {
            return await Invoicing.customerPurchaseDetail(payload)
        } catch (error) {
            throw error
        }
    },
    customerTrackingReport: async (payload) => {
        try { return await Invoicing.customerTrackingReport(payload) } catch (error) { throw error }
    },
    customerTrackingProducts: async (payload) => {
        try { return await Invoicing.customerTrackingProducts(payload) } catch (error) { throw error }
    },
    customerTrackingHistory: async (payload) => {
        try { return await Invoicing.customerTrackingHistory(payload) } catch (error) { throw error }
    },
    fixNegativeBalanceCredits: async (payload) => {
        try {
            const FixNegativeBalanceCredits = require('./classes/FixNegativeBalanceCredits')
            return await FixNegativeBalanceCredits.exec(payload)
        } catch (error) {
            throw error
        }
    },
}
const Invoicing = require('./classes/Invoicing')


module.exports = {
    invoiceDetails: async (payload) => {
        try {
            return await Invoicing.invoiceDetails(payload)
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
                .select({ name: 1, address: 1 })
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

            const activeOrder = await Invoice.find({
                company: company_oid,
                isArchived: false,
                invoice_type: "order",
                createdAt: {
                    $gte: dayjs().startOf('day').toDate(),
                    $lte: dayjs().endOf('day').toDate()
                }

            }).sort({ createdAt: -1 }).select({ _id: 1, table: 1 }).lean()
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


            const tableOrderMap = {};
            activeOrder.forEach(order => {
                if (order.table) {
                    tableOrderMap[order.table.toString()] = order._id.toString();
                }
            });

            const tablesWithOrderInfo = tables.map(table => {
                const tableId = table._id.toString();
                const orderId = tableOrderMap[tableId];

                const result = {
                    ...table,
                    order_id: orderId || null,
                    state: orderId ? "busy" : (table.state === "busy" ? "busy" : "free"),
                };

                return result;
            });

            return tablesWithOrderInfo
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

        console.log("ProcessPayment - Payload recibido:", { order_id, company_id, amount, ...data });

        try {
            // Validar que order_id existe
            if (!order_id) {
                console.log("ProcessPayment - Error: No se proporcionó order_id");
                throw new Error("El ID de la factura es requerido");
            }

            const remission = await Invoice.findOne({ _id: order_id, company: company_id })
                .select({ invoice_type: 1, isArchived: 1, credit_info: 1 })
                .lean()

            console.log("ProcessPayment - Factura encontrada:", remission);

            // Mantener registro de operaciones realizadas para garantizar respuesta completa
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

            console.log("ProcessPayment - ¿Puede procesar pagos?", can_process_payments, {
                "remission existe": !!remission,
                "invoice_type es remission": remission?.invoice_type === "remission",
                "amount > 0": amount > 0,
                "no está archivada": remission?.isArchived === false,
                "es a crédito": remission?.credit_info?.is_credit === true
            });

            if (can_process_payments) { 
                const Movement = require('../MovementsController/classes');
                // Corregir: No se está pasando la variable session
                const movement = new Movement({ enable_transaction: false });
                console.log("ProcessPayment - Antes de registrar pago con datos:", {...data, amount, invoice_id: order_id, company_id});
                
                await movement.registerPaymentPosInvoice({...data, amount, invoice_id: order_id, company_id});
                console.log("ProcessPayment - Pago registrado exitosamente");
                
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
    }
}
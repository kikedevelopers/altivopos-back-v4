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

            if (!company) throw new HttpError(404, "No se encontró el negocio.")

            const company_config = await CompanyConfig.findOne({ company: company_oid })
                .select({ _id: 0, updatedAt: 0, company: 0 })
                .populate({
                    path: 'pos',
                    select: { _id: 0 }
                })
                .lean()

            if (!company_config) throw new HttpError(404, "No se encontró la configuración del negocio.")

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
        const Validation = require('../../classes/Validation')
        const HttpError = require('../../classes/HttpError')

        try {
            const { user_id } = (payload || {})
            const user_oid = Validation.oid(user_id, "El identificador del usuario no es válido.")
            const user = await Users.findOne({ _id: user_oid })
                .select({ _id: 0, createdAt: 0, updatedAt: 0, company: 0, password: 0 })
                .lean()

            if (!user) throw new HttpError(404, "No se encontró el usuario.")

            user.full_name = `${user.name} ${(user?.last_name || "")}`.trim()

            return {
                ...user,
            }
        } catch (error) {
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
            //await Tables.syncTableState({ company_id })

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
}
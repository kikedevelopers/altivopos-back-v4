module.exports = class FindTable {
    constructor() { }

    #HttpError = require('../../../../../classes/HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #model_table = require('../../../../../database/models/Tables');

    async all({ company_id }) {
        if ((this.#isValidObjectId(company_id) === false)) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')

        const tables = await this.#model_table.find({ company: company_id })
            .select({ name: 1, table_category: 1, createdAt: 1 })
            .populate({
                path: "table_category",
                select: { name: 1, }
            })
            .sort({ createdAt: -1 })
            .lean()

        return tables
    }

    async one({ company_id, table_id }) {
        if ((this.#isValidObjectId(company_id) === false)) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if ((this.#isValidObjectId(table_id) === false)) throw new this.#HttpError("El identificador de la mesa es requerido.", 400, 'VALIDATION_ERROR')

        const table = await this.#model_table.findOne({ _id: table_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: "table_category",
                select: { name: 1, }
            })
            .sort({ createdAt: -1 })
            .lean()

        return table
    }

    async pos({ company_id }) {
        if ((this.#isValidObjectId(company_id) === false)) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')

        const Invoice = require('../../../../../database/models/Invoices');
        const dayjs = require('dayjs')

        // Obtener órdenes activas
        const activeOrders = await Invoice.find({
            company: company_id,
            isArchived: false,
            invoice_type: "order",
            createdAt: {
                $gte: dayjs().startOf('day').toDate(),
                $lte: dayjs().endOf('day').toDate()
            }
        })
            .sort({ createdAt: -1 })
            .select({ _id: 1, table: 1, total: 1 })
            .lean();

        // Obtener mesas
        const tables = await this.#model_table.find({ company: company_id, isArchived: false })
            .populate({
                path: 'table_category',
                select: { _id: 0, company: 0, created_by: 0, isArchived: 0, createdAt: 0, updatedAt: 0 }
            })
            .select({ createdAt: 0, updatedAt: 0, company: 0, isArchived: 0, created_by: 0 })
            .lean();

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
    }
}
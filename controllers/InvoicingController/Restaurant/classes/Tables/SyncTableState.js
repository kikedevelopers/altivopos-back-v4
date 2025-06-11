
module.exports = class SincTableState {
    constructor() { }

    #HttpError = require('../../../../../classes/HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #model_table = require('../../../../../database/models/Tables');

/**
 * Sincroniza el estado de las mesas con las órdenes activas del día usando bulkWrite para mayor eficiencia
 * @param {string} company_id - ID de la empresa
 * @returns {Promise<number>} - Número de mesas actualizadas
 */
async syncTableStatesWithBulkWrite({company_id}) {
    console.log("🚀 ~ file: SyncTableState.js:15 ~ company_id:", company_id)
    if ((this.#isValidObjectId(company_id) === false)) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
    
    const Invoice = require('../../../../../database/models/Invoices');
    const dayjs = require('dayjs');
    
    try {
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
        .select({ _id: 1, table: 1 })
        .lean();
        
        // Crear conjunto de IDs de mesas con órdenes activas
        const tablesWithActiveOrders = new Set();
        activeOrders.forEach(order => {
            if (order.table) {
                tablesWithActiveOrders.add(order.table.toString());
            }
        });
        
        // Obtener todas las mesas
        const tables = await this.#model_table.find({ 
            company: company_id, 
            isArchived: false 
        })
        .select({ _id: 1, state: 1 })
        .lean();
        
        // Preparar operaciones de bulkWrite
        const bulkOperations = [];
        
        // Para cada mesa ocupada, verificar si tiene una orden activa
        const busyTables = tables.filter(table => table.state === "busy");
        for (const table of busyTables) {
            const tableId = table._id.toString();
            
            // Si la mesa está marcada como ocupada pero no tiene orden activa, liberarla
            if (!tablesWithActiveOrders.has(tableId)) {
                bulkOperations.push({
                    updateOne: {
                        filter: { _id: table._id, company: company_id },
                        update: { $set: { state: "free" } }
                    }
                });
            }
        }
        
        // Para cada mesa con orden activa, asegurarse de que esté marcada como ocupada
        for (const tableId of tablesWithActiveOrders) {
            const table = tables.find(t => t._id.toString() === tableId);
            if (table && table.state !== "busy") {
                bulkOperations.push({
                    updateOne: {
                        filter: { _id: table._id, company: company_id },
                        update: { $set: { state: "busy" } }
                    }
                });
            }
        }
        
        // Ejecutar operaciones de bulkWrite si hay alguna
        if (bulkOperations.length > 0) {
            const result = await this.#model_table.bulkWrite(bulkOperations);
            console.log(`${bulkOperations.length} mesas actualizadas con bulkWrite`);
            return bulkOperations.length;
        }
        
        return 0;
    } catch (error) {
        console.error('Error al sincronizar estado de mesas con bulkWrite:', error);
        throw error;
    }
}
}

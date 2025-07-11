const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')
const SaveCloseDailyInventory = require('./SaveCloseDailyInventory')

module.exports = class UpdateCloseDailyInventory {
    constructor() {
        this.close_daily_inventory_model = require('../../../database/models/CloseDailyInventory')
        this.saveCloseDailyInventory = new SaveCloseDailyInventory()
    }

    /**
     * Ejecuta el proceso de actualizar un cierre diario de inventario
     * @param {Object} params - Parámetros para la actualización
     * @param {string} params.close_id - ID del cierre a actualizar
     * @param {string} params.company_id - ID de la compañía
     * @param {string} params.user_id - ID del usuario que realiza la actualización
     * @param {string} params.user_name - Nombre del usuario que realiza la actualización
     * @returns {Promise<Object>} - Cierre diario de inventario actualizado
     */
    async exec(params) {
        try {
            const { close_id, company_id, user_id, user_name } = params
            
            if (!close_id || !isValidObjectId(close_id)) {
                throw new HttpError(400, 'ID de cierre inválido')
            }
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            // Verificar si el cierre existe
            const existingClose = await this.close_daily_inventory_model.findOne({
                _id: close_id,
                company: company_id
            })
            
            if (!existingClose) {
                throw new HttpError(404, 'Cierre diario de inventario no encontrado')
            }
            
            // Calcular datos de inventario actualizados
            const inventoryData = await this.saveCloseDailyInventory.calculateInventoryData(company_id)
            
            // Actualizar el cierre
            const updatedClose = await this.close_daily_inventory_model.findByIdAndUpdate(
                close_id,
                {
                    $set: {
                        initial_inventory: inventoryData.initial_inventory,
                        final_inventory: inventoryData.final_inventory,
                        sales_total: inventoryData.sales_total,
                        cost_total: inventoryData.cost_total,
                        profit_total: inventoryData.profit_total,
                        purchases_total: inventoryData.purchases_total,
                        returns_total: inventoryData.returns_total,
                        inventory_details: inventoryData.inventory_details,
                        'created_by._id': user_id || existingClose.created_by._id,
                        'created_by.name': user_name || existingClose.created_by.name
                    }
                },
                { new: true }
            )
            
            // Invalidar caché si es necesario (similar a como se hace en el sistema de productos)
            try {
                const Redis = require('../../../classes/Redis')
                // Usar el método estático deletePattern en lugar de crear una instancia
                await Redis.deletePattern(`${company_id}:inventory_*`)
                console.log('Caché de inventario invalidado')
            } catch (redisError) {
                console.error('Error al invalidar caché de inventario:', redisError)
                // No interrumpir el flujo principal si hay error en Redis
            }
            
            return updatedClose
        } catch (error) {
            console.error('Error al actualizar cierre diario de inventario:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al actualizar cierre diario de inventario: ' + error.message)
        }
    }
}

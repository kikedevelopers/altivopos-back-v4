const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class DeleteCloseDailyInventory {
    constructor() {
        this.close_daily_inventory_model = require('../../../database/models/CloseDailyInventory')
    }

    /**
     * Ejecuta el proceso de eliminar un cierre diario de inventario
     * @param {Object} params - Parámetros para la eliminación
     * @param {string} params.close_id - ID del cierre a eliminar
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Object>} - Resultado de la eliminación
     */
    async exec(params) {
        try {
            const { close_id, company_id } = params
            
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
            
            // Eliminar el cierre
            await this.close_daily_inventory_model.findByIdAndDelete(close_id)
            
            // Invalidar caché si es necesario
            try {
                const Redis = require('../../../classes/Redis')
                // Usar el método estático deletePattern en lugar de crear una instancia
                await Redis.deletePattern(`${company_id}:inventory_*`)
                console.log('Caché de inventario invalidado')
            } catch (redisError) {
                console.error('Error al invalidar caché de inventario:', redisError)
                // No interrumpir el flujo principal si hay error en Redis
            }
            
            return { deleted: true, message: 'Cierre diario de inventario eliminado exitosamente' }
        } catch (error) {
            console.error('Error al eliminar cierre diario de inventario:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al eliminar cierre diario de inventario: ' + error.message)
        }
    }
}

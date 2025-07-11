const SaveCloseDailyInventory = require('./clases/SaveCloseDailyInventory')
const GetCloseDailyInventory = require('./clases/GetCloseDailyInventory')
const UpdateCloseDailyInventory = require('./clases/UpdateCloseDailyInventory')
const DeleteCloseDailyInventory = require('./clases/DeleteCloseDailyInventory')

/**
 * Controlador para el cierre diario de inventario
 */
class CloseDailyInventoryController {
    /**
     * Guarda un nuevo cierre diario de inventario
     * @param {Object} params - Parámetros para guardar el cierre
     * @returns {Promise<Object>} - Resultado del cierre
     */
    static async saveCloseDailyInventory(params) {
        try {
            const { company_id, user_id, user_name } = params
            
            const saveCloseDailyInventory = new SaveCloseDailyInventory()
            const result = await saveCloseDailyInventory.exec({
                company_id,
                user_id,
                user_name
            })
            
            return result
        } catch (error) {
            console.error('Error al guardar cierre diario de inventario:', error)
            throw error
        }
    }
    
    /**
     * Obtiene un cierre diario de inventario por ID
     * @param {Object} params - Parámetros para obtener el cierre
     * @returns {Promise<Object>} - Cierre diario de inventario
     */
    static async getCloseDailyInventoryById(params) {
        try {
            const { close_id, company_id } = params
            
            const getCloseDailyInventory = new GetCloseDailyInventory()
            const result = await getCloseDailyInventory.getById({
                close_id,
                company_id
            })
            
            return result
        } catch (error) {
            console.error('Error al obtener cierre diario de inventario:', error)
            throw error
        }
    }
    
    /**
     * Obtiene cierres diarios de inventario por fecha
     * @param {Object} params - Parámetros para obtener los cierres
     * @returns {Promise<Array>} - Lista de cierres diarios de inventario
     */
    static async getCloseDailyInventoryByDate(params) {
        try {
            const { date, company_id } = params
            
            const getCloseDailyInventory = new GetCloseDailyInventory()
            const result = await getCloseDailyInventory.getByDate({
                date,
                company_id
            })
            
            return result
        } catch (error) {
            console.error('Error al obtener cierres diarios de inventario:', error)
            throw error
        }
    }
    
    /**
     * Obtiene cierres diarios de inventario por rango de fechas
     * @param {Object} params - Parámetros para obtener los cierres
     * @returns {Promise<Array>} - Lista de cierres diarios de inventario
     */
    static async getCloseDailyInventoryByDateRange(params) {
        try {
            const { startDate, endDate, company_id } = params
            
            const getCloseDailyInventory = new GetCloseDailyInventory()
            const result = await getCloseDailyInventory.getByDateRange({
                startDate,
                endDate,
                company_id
            })
            
            return result
        } catch (error) {
            console.error('Error al obtener cierres diarios de inventario:', error)
            throw error
        }
    }
    
    /**
     * Obtiene el último cierre diario de inventario
     * @param {Object} params - Parámetros para obtener el último cierre
     * @returns {Promise<Object>} - Último cierre diario de inventario
     */
    static async getLastCloseDailyInventory(params) {
        try {
            const { company_id } = params
            
            const getCloseDailyInventory = new GetCloseDailyInventory()
            const result = await getCloseDailyInventory.getLast({
                company_id
            })
            
            return result
        } catch (error) {
            console.error('Error al obtener último cierre diario de inventario:', error)
            throw error
        }
    }
    
    /**
     * Actualiza un cierre diario de inventario
     * @param {Object} params - Parámetros para actualizar el cierre
     * @returns {Promise<Object>} - Cierre diario de inventario actualizado
     */
    static async updateCloseDailyInventory(params) {
        try {
            const { close_id, company_id, user_id, user_name } = params
            
            const updateCloseDailyInventory = new UpdateCloseDailyInventory()
            const result = await updateCloseDailyInventory.exec({
                close_id,
                company_id,
                user_id,
                user_name
            })
            
            return result
        } catch (error) {
            console.error('Error al actualizar cierre diario de inventario:', error)
            throw error
        }
    }
    
    /**
     * Elimina un cierre diario de inventario
     * @param {Object} params - Parámetros para eliminar el cierre
     * @returns {Promise<Object>} - Resultado de la eliminación
     */
    static async deleteCloseDailyInventory(params) {
        try {
            const { close_id, company_id } = params
            
            const deleteCloseDailyInventory = new DeleteCloseDailyInventory()
            const result = await deleteCloseDailyInventory.exec({
                close_id,
                company_id
            })
            
            return result
        } catch (error) {
            console.error('Error al eliminar cierre diario de inventario:', error)
            throw error
        }
    }
}

module.exports = CloseDailyInventoryController

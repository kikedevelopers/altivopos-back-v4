const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class GetCloseDailyInventory {
    constructor() {
        this.close_daily_inventory_model = require('../../../database/models/CloseDailyInventory')
    }

    /**
     * Obtiene un cierre diario de inventario por ID
     * @param {Object} params - Parámetros para la consulta
     * @param {string} params.close_id - ID del cierre
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Object>} - Cierre diario de inventario
     */
    async getById(params) {
        try {
            const { close_id, company_id } = params
            
            if (!close_id || !isValidObjectId(close_id)) {
                throw new HttpError(400, 'ID de cierre inválido')
            }
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            const close = await this.close_daily_inventory_model.findOne({
                _id: close_id,
                company: company_id
            })
            
            if (!close) {
                throw new HttpError(404, 'Cierre diario de inventario no encontrado')
            }
            
            return close
        } catch (error) {
            console.error('Error al obtener cierre diario de inventario:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al obtener cierre diario de inventario: ' + error.message)
        }
    }
    
    /**
     * Obtiene cierres diarios de inventario por fecha
     * @param {Object} params - Parámetros para la consulta
     * @param {string} params.date - Fecha en formato YYYY-MM-DD
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Array>} - Lista de cierres diarios de inventario
     */
    async getByDate(params) {
        try {
            const { date, company_id } = params
            
            if (!date) {
                throw new HttpError(400, 'Fecha inválida')
            }
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            // Crear objeto Date para la fecha proporcionada
            const targetDate = new Date(date)
            targetDate.setHours(0, 0, 0, 0)
            
            const nextDay = new Date(targetDate)
            nextDay.setDate(nextDay.getDate() + 1)
            
            const closes = await this.close_daily_inventory_model.find({
                company: company_id,
                date: { $gte: targetDate, $lt: nextDay }
            }).sort({ date: -1 })
            
            return closes
        } catch (error) {
            console.error('Error al obtener cierres diarios de inventario por fecha:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al obtener cierres diarios de inventario por fecha: ' + error.message)
        }
    }
    
    /**
     * Obtiene cierres diarios de inventario por rango de fechas
     * @param {Object} params - Parámetros para la consulta
     * @param {string} params.startDate - Fecha inicial en formato YYYY-MM-DD
     * @param {string} params.endDate - Fecha final en formato YYYY-MM-DD
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Array>} - Lista de cierres diarios de inventario
     */
    async getByDateRange(params) {
        try {
            const { startDate, endDate, company_id } = params
            
            if (!startDate || !endDate) {
                throw new HttpError(400, 'Fechas inválidas')
            }
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            // Crear objetos Date para las fechas proporcionadas
            const start = new Date(startDate)
            start.setHours(0, 0, 0, 0)
            
            const end = new Date(endDate)
            end.setHours(23, 59, 59, 999)
            
            const closes = await this.close_daily_inventory_model.find({
                company: company_id,
                date: { $gte: start, $lte: end }
            }).sort({ date: -1 })
            
            return closes
        } catch (error) {
            console.error('Error al obtener cierres diarios de inventario por rango de fechas:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al obtener cierres diarios de inventario por rango de fechas: ' + error.message)
        }
    }
    
    /**
     * Obtiene el último cierre diario de inventario
     * @param {Object} params - Parámetros para la consulta
     * @param {string} params.company_id - ID de la compañía
     * @returns {Promise<Object>} - Último cierre diario de inventario
     */
    async getLast(params) {
        try {
            const { company_id } = params
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            const close = await this.close_daily_inventory_model.findOne({
                company: company_id
            }).sort({ date: -1 }).limit(1)
            
            if (!close) {
                throw new HttpError(404, 'No se encontraron cierres diarios de inventario')
            }
            
            return close
        } catch (error) {
            console.error('Error al obtener último cierre diario de inventario:', error)
            throw error instanceof HttpError ? error : new HttpError(500, 'Error al obtener último cierre diario de inventario: ' + error.message)
        }
    }
}

const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class GetTotalDailyCashClose {
    constructor() {
        this.total_daily_cash_close_model = require('../../../database/models/TotalDailyCashClose')
        this.users_model = require('../../../database/models/Users')
        // Importar Redis como una referencia a la clase, no como una instancia
        this.Redis = require('../../../classes/Redis')
    }

    /**
     * Obtiene un cierre total por ID o el último cierre
     * @param {Object} payload - Datos para la consulta
     * @returns {Promise<Object>} - Cierre total encontrado
     */
    async exec({ company_id, total_daily_cash_close_id }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }

            let totalDailyClose
            
            // Si se proporciona un ID específico
            if (total_daily_cash_close_id) {
                if (!isValidObjectId(total_daily_cash_close_id)) {
                    throw new HttpError('El ID del cierre total no es válido.', 400)
                }
                
                // Intentar obtener del caché
                const cacheKey = `total_daily_cash_close_${company_id}:${total_daily_cash_close_id}`
                const cachedData = await this.Redis.get(cacheKey)
                
                if (cachedData) {
                    return cachedData // Ya está en formato JSON
                }
                
                // Si no está en caché, buscar en la base de datos
                totalDailyClose = await this.total_daily_cash_close_model.findOne({
                    _id: total_daily_cash_close_id,
                    company: company_id
                })
                
                if (!totalDailyClose) {
                    throw new HttpError('El cierre total no existe.', 404)
                }
                
                // Guardar en caché
                await this.Redis.set(cacheKey, totalDailyClose, 3600) // 1 hora
            } else {
                // Obtener el último cierre total
                // Intentar obtener del caché
                const cacheKey = `total_daily_cash_close_${company_id}:last`
                const cachedData = await this.Redis.get(cacheKey)
                
                if (cachedData) {
                    return cachedData // Ya está en formato JSON
                }
                
                // Si no está en caché, buscar en la base de datos
                totalDailyClose = await this.total_daily_cash_close_model.findOne({
                    company: company_id
                }).sort({ date: -1 })
                
                if (!totalDailyClose) {
                    throw new HttpError('No se encontraron cierres totales.', 404)
                }
                
                // Guardar en caché
                await this.Redis.set(cacheKey, totalDailyClose, 3600) // 1 hora
            }
            
            return totalDailyClose
            
        } catch (error) {
            console.error('Error al obtener el cierre total:', error)
            throw error
        }
    }

    /**
     * Obtiene un listado de cierres totales con paginación y filtros
     * @param {Object} payload - Datos para la consulta
     * @returns {Promise<Object>} - Listado de cierres totales
     */
    async list({ company_id, filters = {}, page = 1, limit = 10 }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }
            
            // Convertir page y limit a números
            page = parseInt(page) || 1
            limit = parseInt(limit) || 10
            
            // Construir el filtro base
            const query = { company: company_id }
            
            // Aplicar filtros adicionales
            if (filters.status) {
                query.status = filters.status
            }
            
            // Filtro por rango de fechas
            if (filters.start_date && filters.end_date) {
                // Usar dayjs para manejo correcto de fechas en zona horaria local
                const dayjs = require('dayjs');
                const customParseFormat = require('dayjs/plugin/customParseFormat');
                dayjs.extend(customParseFormat);

                // Parsear fechas en zona horaria local (Colombia)
                const startDate = dayjs(filters.start_date, 'YYYY-MM-DD').hour(0).minute(0).second(0).millisecond(0).toDate();
                const endDate = dayjs(filters.end_date, 'YYYY-MM-DD').hour(23).minute(59).second(59).millisecond(999).toDate();
                
                query.date = {
                    $gte: startDate,
                    $lte: endDate
                }
            }
            
            // Intentar obtener del caché
            const cacheKey = `total_daily_cash_close_${company_id}:list:${JSON.stringify(query)}:${page}:${limit}`
            const cachedData = await this.Redis.get(cacheKey)
            
            if (cachedData) {
                return cachedData // Ya está en formato JSON
            }
            
            // Si no está en caché, buscar en la base de datos
            // Calcular el total de documentos
            const total = await this.total_daily_cash_close_model.countDocuments(query)
            
            // Calcular el total de páginas
            const totalPages = Math.ceil(total / limit)
            
            // Obtener los cierres con paginación
            const totalDailyCloses = await this.total_daily_cash_close_model.find(query)
                .sort({ date: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
            
            const result = {
                data: totalDailyCloses,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages
                }
            }
            
            // Guardar en caché
            await this.Redis.set(cacheKey, result, 3600) // 1 hora
            
            return result
            
        } catch (error) {
            console.error('Error al obtener el listado de cierres totales:', error)
            throw error
        }
    }
}

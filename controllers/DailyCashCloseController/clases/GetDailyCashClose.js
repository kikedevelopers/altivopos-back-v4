const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class GetDailyCashClose {
    constructor() {
        this.daily_cash_close_model = require('../../../database/models/DailyCashClose')
    }

    /**
     * Obtiene un cierre de caja diario por ID o el último cierre
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.daily_cash_close_id] - ID del cierre de caja (opcional)
     * @returns {Promise<Object>} - Cierre de caja encontrado
     */
    async exec({ company_id, daily_cash_close_id }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }

            let query = { company: company_id }

            // Si se proporciona un ID específico, buscar por ese ID
            if (daily_cash_close_id) {
                if (!isValidObjectId(daily_cash_close_id)) {
                    throw new HttpError('El ID del cierre de caja no es válido.', 400)
                }
                query._id = daily_cash_close_id
            }

            // Buscar el cierre de caja
            let dailyCashClose

            if (daily_cash_close_id) {
                // Buscar por ID específico
                dailyCashClose = await this.daily_cash_close_model.findOne(query)
            } else {
                // Buscar el último cierre de caja
                dailyCashClose = await this.daily_cash_close_model
                    .findOne(query)
                    .sort({ date: -1 })
            }

            if (!dailyCashClose) {
                throw new HttpError('No se encontró el cierre de caja.', 404)
            }

            return dailyCashClose

        } catch (error) {
            throw error
        }
    }

    /**
     * Obtiene el listado de cierres de caja diarios
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {Object} [payload.filters] - Filtros para la consulta
     * @param {Number} [payload.page=1] - Página actual
     * @param {Number} [payload.limit=10] - Límite de resultados por página
     * @returns {Promise<Object>} - Listado de cierres de caja
     */
    async list({ company_id, filters = {}, page = 1, limit = 10 }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }

            // Convertir page y limit a números
            page = parseInt(page) || 1
            limit = parseInt(limit) || 10

            // Validar que page y limit sean positivos
            if (page < 1) page = 1
            if (limit < 1) limit = 10

            // Calcular el salto para la paginación
            const skip = (page - 1) * limit

            // Construir la consulta base
            let query = { company: company_id }

            // Aplicar filtros adicionales si existen
            if (filters.status) {
                query.status = filters.status
            }

            if (filters.start_date && filters.end_date) {
                const startDate = new Date(filters.start_date)
                const endDate = new Date(filters.end_date)
                
                // Asegurar que las fechas son válidas
                if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
                    query.date = {
                        $gte: startDate,
                        $lte: endDate
                    }
                }
            }

            // Contar el total de documentos que coinciden con la consulta
            const total = await this.daily_cash_close_model.countDocuments(query)

            // Obtener los documentos paginados
            const dailyCashCloses = await this.daily_cash_close_model
                .find(query)
                .sort({ date: -1 })
                .skip(skip)
                .limit(limit)

            // Calcular el total de páginas
            const totalPages = Math.ceil(total / limit)

            // Construir la respuesta
            return {
                data: dailyCashCloses,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages
                }
            }

        } catch (error) {
            throw error
        }
    }
}

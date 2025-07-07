const SaveTotalDailyCashClose = require('./clases/SaveTotalDailyCashClose')
const GetTotalDailyCashClose = require('./clases/GetTotalDailyCashClose')

module.exports = {
    /**
     * Guarda o actualiza un cierre total del día
     * @param {Object} payload - Datos para el cierre total
     * @param {Object} payload.user - Usuario que realiza la acción
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.total_daily_cash_close_id] - ID del cierre total (opcional, para actualización)
     * @returns {Promise<Object>} - Cierre total guardado
     */
    async SaveTotalDailyCashClose(payload) {
        const saveTotalDailyCashClose = new SaveTotalDailyCashClose()
        return await saveTotalDailyCashClose.exec(payload)
    },

    /**
     * Obtiene un cierre total del día por ID o el último cierre
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.total_daily_cash_close_id] - ID del cierre total (opcional)
     * @returns {Promise<Object>} - Cierre total encontrado
     */
    async GetTotalDailyCashClose(payload) {
        const getTotalDailyCashClose = new GetTotalDailyCashClose()
        return await getTotalDailyCashClose.exec(payload)
    },

    /**
     * Obtiene el listado de cierres totales con paginación y filtros
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {Object} [payload.filters] - Filtros para la consulta
     * @param {Number} [payload.page=1] - Página actual
     * @param {Number} [payload.limit=10] - Límite de resultados por página
     * @returns {Promise<Object>} - Listado de cierres totales
     */
    async GetTotalDailyCashCloses(payload) {
        const getTotalDailyCashClose = new GetTotalDailyCashClose()
        return await getTotalDailyCashClose.list(payload)
    }
}

const SaveDailyCashClose = require('./clases/SaveDailyCashClose')
const GetDailyCashClose = require('./clases/GetDailyCashClose')

module.exports = {
    /**
     * Guarda o actualiza un cierre de caja diario
     * @param {Object} payload - Datos para el cierre de caja
     * @param {Object} payload.user - Usuario que realiza la acción
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.daily_cash_close_id] - ID del cierre de caja (opcional, para actualización)
     * @returns {Promise<Object>} - Cierre de caja guardado
     */
    async SaveDailyCashClose(payload) {
        const saveDailyCashClose = new SaveDailyCashClose()
        return await saveDailyCashClose.exec(payload)
    },

    /**
     * Obtiene un cierre de caja diario por ID o el último cierre
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} [payload.daily_cash_close_id] - ID del cierre de caja (opcional)
     * @returns {Promise<Object>} - Cierre de caja encontrado
     */
    async GetDailyCashClose(payload) {
        const getDailyCashClose = new GetDailyCashClose()
        return await getDailyCashClose.exec(payload)
    },

    /**
     * Obtiene el listado de cierres de caja diarios
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {Object} [payload.filters] - Filtros para la consulta
     * @param {Number} [payload.page=1] - Página actual
     * @param {Number} [payload.limit=10] - Límite de resultados por página
     * @returns {Promise<Object>} - Listado de cierres de caja
     */
    async GetDailyCashCloses(payload) {
        const getDailyCashClose = new GetDailyCashClose()
        return await getDailyCashClose.list(payload)
    },

    /**
     * Verifica si un usuario tiene cierres de caja pendientes de días anteriores
     * @param {Object} payload - Datos para la consulta
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} payload.user_id - ID del usuario
     * @returns {Promise<Object>} - { has_pending: boolean, pending_dates: string[] }
     */
    async CheckPendingClosure(payload) {
        const getDailyCashClose = new GetDailyCashClose()
        return await getDailyCashClose.checkPendingClosure(payload)
    },

    /**
     * Genera cierres de caja pendientes de días anteriores para un empleado específico
     * @param {Object} payload
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} payload.employee_id - ID del empleado objetivo
     * @returns {Promise<Object>} - { generated: number }
     */
    async GeneratePendingClosures(payload) {
        const saveDailyCashClose = new SaveDailyCashClose()
        return await saveDailyCashClose.generatePendingClosuresForEmployee(payload)
    }
}
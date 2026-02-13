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

            // Filtrar por creador cuando se provee (para usuarios no-admin)
            if (filters.created_by_id && isValidObjectId(filters.created_by_id)) {
                query['created_by._id'] = new mongoose.Types.ObjectId(filters.created_by_id)
            }

            // Aplicar filtros adicionales si existen
            if (filters.status) {
                query.status = filters.status
            }

            // Manejo de filtros de fecha
            if (filters.start_date && filters.end_date) {
                try {
                    // Construir límites en UTC para evitar descalces por zona horaria
                    const toUTCInterval = (dateStr) => {
                        // Si viene con tiempo (ISO), respetar la fecha y crear inicio/fin UTC
                        if (String(dateStr).includes('T')) {
                            const d = new Date(dateStr)
                            const y = d.getUTCFullYear()
                            const m = d.getUTCMonth()
                            const day = d.getUTCDate()
                            return {
                                start: new Date(Date.UTC(y, m, day, 0, 0, 0, 0)),
                                end: new Date(Date.UTC(y, m, day, 23, 59, 59, 999))
                            }
                        }
                        // Si viene en formato YYYY-MM-DD
                        const [y, m, d] = String(dateStr).split('-').map(n => parseInt(n, 10))
                        return {
                            start: new Date(Date.UTC(y, (m - 1), d, 0, 0, 0, 0)),
                            end: new Date(Date.UTC(y, (m - 1), d, 23, 59, 59, 999))
                        }
                    }

                    const { start: startDate } = toUTCInterval(filters.start_date)
                    const { end: endDate } = toUTCInterval(filters.end_date)
                     
                    // Asegurar que las fechas son válidas
                    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
                        // Usar $gte (mayor o igual que) para la fecha de inicio
                        // y $lte (menor o igual que) para la fecha de fin
                        query.date = {
                            $gte: startDate,
                            $lte: endDate
                        }
                    } else {
                        console.log('Fechas inválidas:', { start_date: filters.start_date, end_date: filters.end_date })
                    }
                } catch (error) {
                    console.error('Error al procesar fechas:', error)
                }
            } else {
                console.log('No se proporcionaron fechas para filtrar')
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

    /**
     * Verifica si un usuario tiene cierres de caja pendientes de días anteriores
     * @param {Object} payload
     * @param {String} payload.company_id - ID de la compañía
     * @param {String} payload.user_id - ID del usuario
     * @returns {Promise<Object>} - { has_pending: boolean, pending_dates: string[] }
     */
    async checkPendingClosure({ company_id, user_id }) {
        try {
            if (!isValidObjectId(company_id) || !isValidObjectId(user_id)) {
                throw new HttpError('IDs no válidos.', 400)
            }

            const invoice_payments_model = require('../../../database/models/InvoicePayments')
            const invoices_model = require('../../../database/models/Invoices')
            const purchase_payments_model = require('../../../database/models/PurchasePayments')
            const variable_expense_model = require('../../../database/models/VariableExpense')
            const movement_model = require('../../../database/models/Movement')

            const companyOid = new mongoose.Types.ObjectId(company_id)
            const uid = new mongoose.Types.ObjectId(user_id)

            console.log('[CheckPendingClosure] company_id:', company_id, 'user_id:', user_id)

            // Buscar fechas con actividad en los últimos 30 días usando aggregation
            const thirtyDaysAgo = new Date()
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
            const now = new Date()

            const dateGroupStage = {
                $group: {
                    _id: {
                        $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'America/Bogota' }
                    }
                }
            }

            // 1. Pagos de facturas (ventas efectivo, consignación, etc.)
            const paymentDates = await invoice_payments_model.aggregate([
                { $match: { company: companyOid, 'registered_by._id': uid, createdAt: { $gte: thirtyDaysAgo, $lte: now }, isArchived: { $ne: true } } },
                dateGroupStage
            ])

            // 2. Facturas creadas (todas, no solo crédito)
            const invoiceDates = await invoices_model.aggregate([
                { $match: { company: companyOid, 'created_by._id': uid, createdAt: { $gte: thirtyDaysAgo, $lte: now }, isArchived: false } },
                dateGroupStage
            ])

            // 3. Pagos a proveedores
            const purchasePayDates = await purchase_payments_model.aggregate([
                { $match: { company: companyOid, 'registered_by._id': uid, createdAt: { $gte: thirtyDaysAgo, $lte: now }, isArchived: { $ne: true } } },
                dateGroupStage
            ])

            // 4. Gastos variables
            const varExpDates = await variable_expense_model.aggregate([
                { $match: { company: companyOid, 'created_by._id': uid, createdAt: { $gte: thirtyDaysAgo, $lte: now }, isArchived: { $ne: true } } },
                dateGroupStage
            ])

            // 5. Traslados (como origen o destino)
            const transferDates = await movement_model.aggregate([
                { $match: { company: companyOid, createdAt: { $gte: thirtyDaysAgo, $lte: now }, movement_type: 'transfer', isArchived: { $ne: true }, $or: [{ 'created_by._id': uid }] } },
                dateGroupStage
            ])

            // Unificar todas las fechas con actividad
            const activityDatesSet = new Set()
            ;[paymentDates, invoiceDates, purchasePayDates, varExpDates, transferDates].forEach(arr => {
                arr.forEach(d => activityDatesSet.add(d._id))
            })

            console.log('[CheckPendingClosure] Fechas con actividad:', Array.from(activityDatesSet).sort())
            console.log('[CheckPendingClosure] Detalle: payments=', paymentDates.map(d=>d._id), 'invoices=', invoiceDates.map(d=>d._id), 'purchPay=', purchasePayDates.map(d=>d._id), 'varExp=', varExpDates.map(d=>d._id), 'transfers=', transferDates.map(d=>d._id))

            if (activityDatesSet.size === 0) {
                console.log('[CheckPendingClosure] Sin actividad en los últimos 30 días')
                return { has_pending: false, pending_dates: [] }
            }

            // 3. Obtener fechas de cierres existentes del usuario
            // Buscar con ObjectId y string para cubrir posibles inconsistencias de tipo
            const existingCloses = await this.daily_cash_close_model.aggregate([
                {
                    $match: {
                        company: companyOid,
                        'created_by._id': { $in: [uid, user_id, String(user_id)] },
                        date: { $gte: thirtyDaysAgo }
                    }
                },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'America/Bogota' }
                        }
                    }
                }
            ])

            const closedDatesSet = new Set()
            existingCloses.forEach(d => closedDatesSet.add(d._id))

            console.log('[CheckPendingClosure] Fechas con cierre:', Array.from(closedDatesSet))

            // 4. Fechas pendientes = actividad - cierres - hoy
            const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) // YYYY-MM-DD
            const pendingDates = Array.from(activityDatesSet)
                .filter(d => !closedDatesSet.has(d) && d !== todayStr)
                .sort()

            console.log('[CheckPendingClosure] Hoy Colombia:', todayStr)
            console.log('[CheckPendingClosure] Fechas pendientes:', pendingDates)

            return {
                has_pending: pendingDates.length > 0,
                pending_dates: pendingDates
            }

        } catch (error) {
            console.error('[CheckPendingClosure] Error:', error)
            throw error
        }
    }
}

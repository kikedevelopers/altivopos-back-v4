const { SuccessResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')
const DailyCashCloseController = require('../controllers/DailyCashCloseController')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

/**
 * Ruta para crear un nuevo cierre de caja diario
 */
router.post('/SaveDailyCashClose', requirePermissions(['create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const { date } = req.body

        const resp = await DailyCashCloseController.SaveDailyCashClose({
            user,
            company_id,
            date
        })

        res.status(201).json(SuccessResponse({
            message: 'Cierre diario registrado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener el último cierre de caja diario 
 */
router.get('/GetLastDailyCashClose', requirePermissions(['view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await DailyCashCloseController.GetDailyCashClose({
            company_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre diario obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener un cierre de caja diario específico
 */
router.get('/GetDailyCashClose/:daily_cash_close_id', requirePermissions(['view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { daily_cash_close_id } = req.params

        const resp = await DailyCashCloseController.GetDailyCashClose({
            company_id,
            daily_cash_close_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre diario obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para listar los cierres de caja diarios con paginación y filtros
 */
router.get('/GetDailyCashCloses', requirePermissions(['view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id, user, user_type, is_employee } = routeLocals(req)
        const { page, limit, status, start_date, end_date } = req.query

        const filters = {}
        if (status) filters.status = status
        if (start_date && end_date) {
            filters.start_date = start_date
            filters.end_date = end_date
        }

        // Determinar si el usuario es admin (puede ver todos los cierres)
        const adminTypes = ['admin', 'owner', 'superadmin', 'development']
        const isAdmin = (!is_employee) || adminTypes.includes(String(user_type || '').toLowerCase())

        // Si no es admin, filtrar por sus propios cierres
        if (!isAdmin && user?._id) {
            filters.created_by_id = user._id
        }

        const resp = await DailyCashCloseController.GetDailyCashCloses({
            company_id,
            filters,
            page,
            limit
        })

        res.status(200).json(SuccessResponse({
            message: 'Listado de cierres diarios obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para verificar si el usuario tiene cierres pendientes de días anteriores
 */
router.get('/CheckPendingClosure', requirePermissions(['create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)

        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')

        const resp = await DailyCashCloseController.CheckPendingClosure({
            company_id,
            user_id: user._id
        })

        res.status(200).json(SuccessResponse({
            message: 'Verificación de cierres pendientes completada.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para generar cierres de caja pendientes de días anteriores para un empleado específico
 * Solo accesible por administradores
 */
router.post('/GeneratePendingClosures', requirePermissions(['view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { employee_id } = req.body

        const resp = await DailyCashCloseController.GeneratePendingClosures({
            company_id,
            employee_id
        })

        res.status(200).json(SuccessResponse({
            message: resp.generated > 0
                ? `Se generaron ${resp.generated} cierre(s) pendiente(s) exitosamente.`
                : 'No se encontraron cierres pendientes para generar.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

// Exportar el router
module.exports = router

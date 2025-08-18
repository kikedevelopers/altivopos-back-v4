const { SuccessResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')
const TotalDailyCashCloseController = require('../controllers/TotalDailyCashCloseController')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

/**
 * Ruta para crear un nuevo cierre total del día
 */
router.post('/SaveTotalDailyCashClose', requirePermissions(['manage_cash'], { mode: 'any' }), async (req, res) => { 
    try {
        const { user, company_id } = routeLocals(req)

        const resp = await TotalDailyCashCloseController.SaveTotalDailyCashClose({
            user,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: 'Cierre total del día registrado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para actualizar un cierre total del día existente
 */
router.put('/SaveTotalDailyCashClose/:total_daily_cash_close_id', requirePermissions(['manage_cash'], { mode: 'any' }), async (req, res) => { 
    try {
        const { user, company_id } = routeLocals(req)
        const { total_daily_cash_close_id } = req.params

        const resp = await TotalDailyCashCloseController.SaveTotalDailyCashClose({
            user,
            company_id,
            total_daily_cash_close_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre total del día actualizado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener el último cierre total del día
 */
router.get('/GetLastTotalDailyCashClose', requirePermissions(['view_finances','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await TotalDailyCashCloseController.GetTotalDailyCashClose({
            company_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre total del día obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener un cierre total del día específico
 */
router.get('/GetTotalDailyCashClose/:total_daily_cash_close_id', requirePermissions(['view_finances','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { total_daily_cash_close_id } = req.params

        const resp = await TotalDailyCashCloseController.GetTotalDailyCashClose({
            company_id,
            total_daily_cash_close_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre total del día obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para listar los cierres totales del día con paginación y filtros
 */
router.get('/GetTotalDailyCashCloses', requirePermissions(['view_finances','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { page, limit, status, start_date, end_date } = req.query

        const filters = {}
        if (status) filters.status = status
        if (start_date && end_date) {
            filters.start_date = start_date
            filters.end_date = end_date
        }

        const resp = await TotalDailyCashCloseController.GetTotalDailyCashCloses({
            company_id,
            filters,
            page,
            limit
        })

        res.status(200).json(SuccessResponse({
            message: 'Listado de cierres totales del día obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

// Exportar el router
module.exports = router

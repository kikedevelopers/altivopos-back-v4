const { SuccessResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')
const DailyCashCloseController = require('../controllers/DailyCashCloseController')

const router = require('express').Router()

/**
 * Ruta para crear un nuevo cierre de caja diario
 */
router.post('/SaveDailyCashClose', async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)

        const resp = await DailyCashCloseController.SaveDailyCashClose({
            user,
            company_id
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
 * Ruta para actualizar un cierre de caja diario existente
 */
router.post('/SaveDailyCashClose/:daily_cash_close_id', async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const { daily_cash_close_id } = req.params

        const resp = await DailyCashCloseController.SaveDailyCashClose({
            user,
            company_id,
            daily_cash_close_id
        })

        res.status(200).json(SuccessResponse({
            message: 'Cierre diario actualizado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener el último cierre de caja diario
 */
router.get('/GetDailyCashClose', async (req, res) => {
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
router.get('/GetDailyCashClose/:daily_cash_close_id', async (req, res) => {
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
router.get('/GetDailyCashCloses', async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { page, limit, status, start_date, end_date } = req.query

        const filters = {}
        if (status) filters.status = status
        if (start_date && end_date) {
            filters.start_date = start_date
            filters.end_date = end_date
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

// Exportar el router
module.exports = router

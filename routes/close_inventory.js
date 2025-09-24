const { SuccessResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')
const CloseDailyInventoryController = require('../controllers/CloseDailyInventoryController')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

/**
 * Ruta para crear un nuevo cierre diario de inventario
 */
router.post('/SaveCloseDailyInventory', requirePermissions(['view_inventory', 'adjust_inventory', 'transfer_inventory'], { mode: 'any' }), async (req, res) => { 
    try {
        const { user, company_id } = routeLocals(req)

        const resp = await CloseDailyInventoryController.saveCloseDailyInventory({
            user_id: user._id,
            user_name: user.name,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: 'Cierre diario de inventario registrado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener un cierre diario de inventario por ID
 */
router.get('/GetCloseDailyInventoryById/:id', requirePermissions(['view_inventory','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { id } = req.params

        const resp = await CloseDailyInventoryController.getCloseDailyInventoryById({
            close_id: id,
            company_id
        })

        res.json(SuccessResponse({
            message: 'Cierre diario de inventario obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener cierres diarios de inventario por fecha
 */
router.get('/GetCloseDailyInventoryByDate/:date', requirePermissions(['view_inventory','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { date } = req.params

        const resp = await CloseDailyInventoryController.getCloseDailyInventoryByDate({
            date,
            company_id
        })

        res.json(SuccessResponse({
            message: 'Cierres diarios de inventario obtenidos exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener cierres diarios de inventario por rango de fechas
 */
router.get('/GetCloseDailyInventoryByDateRange/:startDate/:endDate', requirePermissions(['view_inventory','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { startDate, endDate } = req.params

        const resp = await CloseDailyInventoryController.getCloseDailyInventoryByDateRange({
            startDate,
            endDate,
            company_id
        })

        res.json(SuccessResponse({
            message: 'Cierres diarios de inventario obtenidos exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para obtener el último cierre diario de inventario
 */
router.get('/GetLastCloseDailyInventory', requirePermissions(['view_inventory','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await CloseDailyInventoryController.getLastCloseDailyInventory({
            company_id
        })

        res.json(SuccessResponse({
            message: 'Último cierre diario de inventario obtenido exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para actualizar un cierre diario de inventario
 */
router.post('/UpdateCloseDailyInventory/:id', requirePermissions(['view_inventory','adjust_inventory'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const { id } = req.params

        const resp = await CloseDailyInventoryController.updateCloseDailyInventory({
            close_id: id,
            company_id,
            user_id: user._id,
            user_name: user.name
        })

        res.json(SuccessResponse({
            message: 'Cierre diario de inventario actualizado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

/**
 * Ruta para eliminar un cierre diario de inventario
 */
router.delete('/DeleteCloseDailyInventory/:id', requirePermissions(['view_inventory','adjust_inventory'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { id } = req.params

        const resp = await CloseDailyInventoryController.deleteCloseDailyInventory({
            close_id: id,
            company_id
        })

        res.json(SuccessResponse({
            message: 'Cierre diario de inventario eliminado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

module.exports = router
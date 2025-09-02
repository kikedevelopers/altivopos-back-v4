const { SuccessResponse } = require('../utils/AppResponse')
const FinancialManagementController = require('../controllers/FinancialManagementController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

/** BOLSILLOS **/

router.post('/SavePocket{/:pocket_id}', requirePermissions(['manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { pocket_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await FinancialManagementController.SavePocket({
            ...body,
            pocket_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(pocket_id) ? 'Bolsillo actualizado exitosamente.' : 'Bolsillo registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPocket/:pocket_id', requirePermissions(['view_finances','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { pocket_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await FinancialManagementController.FindOnePocket({
            ...body,
            pocket_id,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: 'Bolsillo obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


/** BANCOS **/

router.post('/SaveBank{/:bank_id}', requirePermissions(['manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { bank_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await FinancialManagementController.SaveBank({
            ...body,
            bank_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(bank_id) ? 'Banco actualizado exitosamente.' : 'Banco registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetBank/:bank_id', requirePermissions(['view_finances','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { bank_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await FinancialManagementController.FindOneBank({
            ...body,
            bank_id,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(resp) ? 'Banco obtenido exitosamente.' : 'Banco no encontrado.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetBanks', requirePermissions(['view_finances','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await FinancialManagementController.FindAllBanks({
            ...queries,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: ((resp??[]).length >= 1) ? 'Bancos obtenidos exitosamente.' : 'No hay bancos registrados.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


/** MOVIMIENTOS FINANCIEROS **/

router.post('/RegisterMovement', requirePermissions(['manage_cash','register_expenses'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await FinancialManagementController.RegisterMovement({
            ...body,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(resp) ? 'Movimiento registrado exitosamente.' : 'Movimiento no registrado.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/RegisterEmployeeBoxMovement', async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        // Validar que el movimiento sea para una caja de empleado
        if (body.entity_type !== 'EmployeeBox') {
            throw new Error('El tipo de entidad debe ser EmployeeBox para este endpoint.')
        }

        const resp = await FinancialManagementController.RegisterEmployeeBoxMovement({
            ...body,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(resp) ? 'Movimiento de caja de empleado registrado exitosamente.' : 'Movimiento no registrado.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


module.exports = router
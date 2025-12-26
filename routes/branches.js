const { SuccessResponse } = require('../utils/AppResponse')
const BranchController = require('../controllers/BranchController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveBranch{/:branch_id}', requirePermissions(['create_products', 'edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { branch_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await BranchController.SaveBranch({
            ...body,
            branch_id,
            user,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: Boolean(branch_id) ? 'Sucursal actualizada exitosamente.' : 'Sucursal registrada exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.post('/ChangeStatusBranch/:branch_id', requirePermissions(['edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { branch_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await BranchController.ChangeStatusBranch({ branch_id, company_id })

        res.status(201).json(SuccessResponse({
            message: 'Sucursal actualizada exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetBranches', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await BranchController.GetBranches({ company_id })

        res.status(201).json(SuccessResponse({
            message: 'Lista de sucursales obtenida exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetBranchesByCompany', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await BranchController.GetBranchesByCompany({ company_id })

        res.status(201).json(SuccessResponse({
            message: 'Lista de sucursales obtenida exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetBranch/:branch_id', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { branch_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await BranchController.GetBranch({ company_id, branch_id })

        res.status(201).json(SuccessResponse({
            message: 'Sucursal obtenida exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

module.exports = router

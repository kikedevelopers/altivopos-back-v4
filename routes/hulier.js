
const HulierController = require("../controllers/HuliersController");

const { SuccessResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get("/GetHuliers", requirePermissions(['view_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const queries = req.query
        const resp = await HulierController.GetHuliers({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Lista de transportistas obtenida exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
});

router.post("/SaveHulier", requirePermissions(['create_suppliers','edit_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { company_id } = routeLocals(req)
        const resp = await HulierController.SaveHulier({ ...body, company_id })
        res.status(201).json(SuccessResponse({
            message: 'Transportista registrado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
});

module.exports = router;
const { SuccessResponse } = require('../utils/AppResponse')
const Controller = require('../controllers/CustomerClassificationController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

// Listar por tipo
router.get('/CustomerClassifications', requirePermissions(['view_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { type, include_archived, q } = req.query
        const payload = await Controller.list({ company_id, type, include_archived: include_archived === 'true', q })
        res.status(200).json(SuccessResponse({ message: 'Listado obtenido', payload }))
    } catch (error) { throw error }
})

// Crear
router.post('/CustomerClassifications', requirePermissions(['create_customers','edit_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id, user } = routeLocals(req)
        const { name, type } = req.body
        const payload = await Controller.create({ company_id, user, name, type })
        res.status(201).json(SuccessResponse({ message: 'Registro creado', payload }))
    } catch (error) { throw error }
})

// Actualizar nombre
router.put('/CustomerClassifications/:id', requirePermissions(['edit_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { id } = req.params
        const { name } = req.body
        const payload = await Controller.update({ company_id, id, name })
        res.status(200).json(SuccessResponse({ message: 'Registro actualizado', payload }))
    } catch (error) { throw error }
})

// Archivar/Desarchivar
router.post('/CustomerClassifications/ToggleArchive/:id', requirePermissions(['edit_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { id } = req.params
        const payload = await Controller.toggleArchive({ company_id, id })
        res.status(200).json(SuccessResponse({ message: 'Estado actualizado', payload }))
    } catch (error) { throw error }
})

module.exports = router

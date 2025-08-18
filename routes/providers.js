const { SuccessResponse } = require('../utils/AppResponse')
const ProviderController = require('../controllers/ProviderController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveProvider{/:provider_id}', requirePermissions(['create_suppliers','edit_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { provider_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await ProviderController.SaveProvider({
            ...body,
            provider_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(provider_id) ? 'Datos del proveedor actualizados exitosamente.' : 'Proveedor registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangeProviderStatus/:provider_id', requirePermissions(['edit_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const { provider_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await ProviderController.ChangeProviderStatus({ company_id, provider_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Proveedor archivado exitosamente' : 'Proveedor recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProviders', requirePermissions(['view_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const queries = req.query
        const resp = await ProviderController.GetProviders({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Lista de proveedores obtenida exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProvider/:provider_id', requirePermissions(['view_suppliers'], { mode: 'any' }), async (req, res) => {
    try {
        const { provider_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await ProviderController.GetProvider({ company_id, provider_id })
        res.status(200).json(SuccessResponse({
            message: 'Proveedor obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


module.exports = router
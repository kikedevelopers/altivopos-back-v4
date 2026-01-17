const PurchaseController = require('../controllers/PurchaseController')
const { SuccessResponse, ErrorResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SavePurchase', requirePermissions('create_purchases'), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await PurchaseController.SavePurchase({ ...body, user, company_id })
        res.status(201).json(SuccessResponse({
            message: 'Compra registrada exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.put('/EditPurchase/:purchase_id', requirePermissions(['edit_purchases', 'create_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const { purchase_id } = req.params
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await PurchaseController.EditPurchase({ 
            purchase_id, 
            ...body, 
            user, 
            company_id,
            created_by: user // Mantener referencia del usuario que edita
        })
        res.status(200).json(SuccessResponse({
            message: 'Compra editada exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangePurchaseStatus/:purchase_id', requirePermissions('void_purchases'), async (req, res) => {
    try {
        const { purchase_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await PurchaseController.ChangePurchaseStatus({ purchase_id, company_id })
        res.status(200).json(SuccessResponse({
            message: 'Estado de la compra actualizado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/AddPaymentsPurchase', requirePermissions(['create_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await PurchaseController.AddPaymentsPurchase({ ...body, user, company_id })
        res.status(201).json(SuccessResponse({
            message: 'Abono registrado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPurchases', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetPurchases({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de compras obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProvidersByPurchase', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetProviders({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de proveedores obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProviderDayReteFuenteSummary', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetProviderDayReteFuenteSummary({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Resumen de retefuente del proveedor obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProductsByPurchase', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetProductsByPurchase({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de productos obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
}) 

router.get('/GetPocketsPurchase', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetPockets({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de bolsillos obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetCompanyPockets', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetCompanyPockets({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'bolsillo principal obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPurchase/:purchase_id', requirePermissions(['view_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const { purchase_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await PurchaseController.GetPurchase({ purchase_id, company_id })
        res.status(200).json(SuccessResponse({
            message: 'Compras obtenida exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPaymentMethods', requirePermissions(['view_purchases', 'view_reports', 'collect_credits', 'view_credits', 'grant_credits'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetPaymentMethods({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de métodos de pago obtenidos exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPurchaseReport', requirePermissions(['view_purchases','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetPurchaseReport({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de compras obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ProcessMultiplePurchasePayments', requirePermissions(['create_purchases'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)
        const resp = await PurchaseController.ProcessMultiplePurchasePayments({ ...body, user, company_id })
        res.status(201).json(SuccessResponse({
            message: 'Proceso de pagos para múltiples facturas completado',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
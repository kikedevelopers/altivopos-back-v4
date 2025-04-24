const PurchaseController = require('../controllers/PurchaseController')
const { SuccessResponse, ErrorResponse } = require('../utils/AppResponse')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.post('/SavePurchase', async (req, res) => {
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

router.post('/ChangePurchaseStatus/:purchase_id', async (req, res) => {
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

router.post('/AddPaymentsPurchase', async (req, res) => {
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

router.post('/PaymentsPurchase', async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await PurchaseController.PaymentsPurchase({ ...body, user, company_id })
        
        res.status(201).json(SuccessResponse({
            message: resp.message,
            payload: {
                successful: resp.successful,
                failed: resp.failed
            }
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPurchases', async (req, res) => {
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

router.get('/GetProvidersByPurchase', async (req, res) => {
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

router.get('/GetProductsByPurchase', async (req, res) => {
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

router.get('/GetPocketsPurchase', async (req, res) => {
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

router.get('/GetCompanyPockets', async (req, res) => {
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

router.get('/GetPurchase/:purchase_id', async (req, res) => {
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

router.get('/GetPaymentMethods', async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await PurchaseController.GetPaymentMethods({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Listado de métodos de pago obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPurchaseReport', async (req, res) => {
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

module.exports = router
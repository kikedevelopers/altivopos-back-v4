const { SuccessResponse } = require('../utils/AppResponse')
const InvoicingController = require('../controllers/InvoicingController')
const routeLocals = require('../utils/RouteLocals')
const redisCache = require('../middlewares/RedisCache')
const Redis = require('../classes/Redis')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get('/PosCompanyInfo', requirePermissions(['view_sales','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await InvoicingController.companyInfo({ company_id })

        res.status(201).json(SuccessResponse({
            message: `Información de la empresa obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/PosUserInfo', requirePermissions(['view_sales','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { user_id, is_employee, user_type } = routeLocals(req)
        const resp = await InvoicingController.posUserInfo({ user_id, is_employee, user_type })

        res.status(201).json(SuccessResponse({
            message: `Información del usuario obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        console.error('Error en ruta PosUserInfo:', error)
        throw error
    }
})

router.get('/PosProducts', requirePermissions(['view_products','view_sales'], { mode: 'any' }), redisCache('pos_products', ({ company_id }) => `${company_id}:pos_products`), async (req, res) => {
    try {
        const { company_id, redis_cache_key } = routeLocals(req)
        const resp = await InvoicingController.posProducts({ company_id })

        await Redis.set(redis_cache_key, resp, 600) // 10 minutos en caché
        res.status(201).json(SuccessResponse({
            message: `Información de la empresa obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/PosCustomers', requirePermissions(['view_customers','view_sales'], { mode: 'any' }), redisCache('pos_customers', ({ company_id }) => `${company_id}:pos_customers`), async (req, res) => {
    try {
        const { company_id, redis_cache_key } = routeLocals(req)
        const resp = await InvoicingController.posCustomers({ company_id })

        await Redis.set(redis_cache_key, resp, 600) // 10 minutos en caché
        res.status(201).json(SuccessResponse({
            message: `Información de la empresa obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/PosTables', requirePermissions(['view_restaurant','view_sales'], { mode: 'any' }), redisCache('pos_tables', ({ company_id }) => `${company_id}:pos_tables`),  async (req, res) => {
    try { 
        const { company_id, redis_cache_key } = routeLocals(req)
        const resp = await InvoicingController.posTables({ company_id })

        await Redis.set(redis_cache_key, resp, 600) // 10 minutos en caché
        res.status(201).json(SuccessResponse({
            message: `Información de la empresa obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ProcessPayment', requirePermissions(['create_sales','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const body = req.body
        const resp = await InvoicingController.processPayment({ ...body, user, company_id })
        // Si el pago se procesó correctamente, invalidar cachés relacionados
        if (resp === true) {
            // Invalidar caché de facturas - usar el mismo formato que en Invoicing.js
            const invoiceCacheKey = `invoice_data_${company_id}:${body.order_id}`
            await Redis.delete(invoiceCacheKey)

            // Invalidar caché de reportes de crédito
            const creditReportCacheKey = `${company_id}:credit_report`
            await Redis.delete(creditReportCacheKey)
        }

        res.status(201).json(SuccessResponse({
            message: `Proceso de pago completado exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ProcessMultipleInvoicePayments', requirePermissions(['create_sales','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const body = req.body || {}
        const resp = await InvoicingController.processMultipleInvoicePayments({ ...body, user, company_id })

        // Invalidar caché de cada factura incluida y el reporte de crédito
        try {
            const invoices = Array.isArray(body?.invoices) ? body.invoices : []
            for (const inv of invoices) {
                if (inv?.invoice_id) {
                    const invoiceCacheKey = `invoice_data_${company_id}:${inv.invoice_id}`
                    await Redis.delete(invoiceCacheKey)
                }
            }
            const creditReportCacheKey = `${company_id}:credit_report`
            await Redis.delete(creditReportCacheKey)
        } catch (err) {
            console.warn('No fue posible invalidar algunas claves de cache en pagos múltiples:', err?.message)
        }

        res.status(201).json(SuccessResponse({
            message: `Proceso de pagos múltiples completado exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
const { SuccessResponse } = require('../utils/AppResponse')
const InvoicingController = require('../controllers/InvoicingController')
const routeLocals = require('../utils/RouteLocals')
const redisCache = require('../middlewares/RedisCache')
const Redis = require('../classes/Redis')

const router = require('express').Router()

router.get('/PosCompanyInfo', async (req, res) => {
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

router.get('/PosUserInfo', async (req, res) => {
    try {
        const { user_id } = routeLocals(req)
        const resp = await InvoicingController.posUserInfo({ user_id })

        res.status(201).json(SuccessResponse({
            message: `Información del usuario obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/PosProducts', redisCache('pos_products', ({ company_id }) => `${company_id}:pos_products`), async (req, res) => {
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

router.get('/PosCustomers', redisCache('pos_customers', ({ company_id }) => `${company_id}:pos_customers`), async (req, res) => {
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

router.get('/PosTables', redisCache('pos_tables', ({ company_id }) => `${company_id}:pos_tables`),  async (req, res) => {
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

router.post('/ProcessPayment', async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const body = req.body
        const resp = await InvoicingController.processPayment({ ...body, user, company_id })

        res.status(201).json(SuccessResponse({
            message: `Proceso de pago completado exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
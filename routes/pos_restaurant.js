const { SuccessResponse } = require('../utils/AppResponse')
const RestaurantController = require('../controllers/InvoicingController/Restaurant')
const routeLocals = require('../utils/RouteLocals')
const Redis = require('../classes/Redis')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/Restaurant/SaveOrder{/:order_id}', requirePermissions(['register_order','create_sales'], { mode: 'any' }), async (req, res) => {
    try {

        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        let resp = null

        if (order_id) {
            resp = await RestaurantController.updateOrder({ ...body, user, company_id, order_id })
        } else {
            resp = await RestaurantController.saveOrder({ ...body, order_id, user, company_id })
        }

        // Limpiar caché de mesas para forzar una recarga fresca
        const tablesCacheKey = `${company_id}:pos_tables`
        await Redis.delete(tablesCacheKey)

        // Limpiar caché de facturas relacionadas con esta compañía
        const invoicePattern = `invoice_data_${company_id}:*`
        await Redis.deletePattern(invoicePattern)

        // Emitir mesas actualizadas via socket con order_id y amount correctos
        try {
            if (req.io) {
                const Tables = require('../controllers/InvoicingController/Restaurant/classes/Tables')
                const tables = await Tables.getPos({ company_id })
                req.io.to(`${company_id}`).emit('pos_tables', tables)
                console.log(`[Socket] Emitido pos_tables a sala ${company_id} tras SaveOrder`)
            }
        } catch (err) {
            console.error('[Socket] Error al emitir pos_tables tras SaveOrder:', err)
        }

        res.status(201).json(SuccessResponse({
            message: Boolean(order_id) ? `El pedido se actualizo exitosamente #P-${resp['order_number']}..` : `El pedido se registro exitosamente #P-${resp['order_number']}.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/Restaurant/GetOrders', requirePermissions(['see_order_list','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id, user_id, is_employee, user_type } = routeLocals(req)
        const role_privileges = req?.locals?.role_privileges || null
        const { min_date, max_date } = req.query

        const isAdminLike = (!is_employee && ['super','admin','development'].includes(user_type)) || role_privileges === 'all'
        const resp = await RestaurantController.getOrders({ 
            company_id, 
            start_date: min_date, 
            end_date: max_date,
            filter_user_id: isAdminLike ? null : user_id,
        })

        res.status(201).json(SuccessResponse({
            message: `Lista de órdenes obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/Restaurant/GetOrder/:order_id', requirePermissions(['see_order_list','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.getOrder({ ...body, order_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: "Pedido obtenido exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/Restaurant/GetRemissionById/:order_id', requirePermissions(['see_order_list','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.getRemissionById({ ...body, order_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: "Remisión obtenida exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Restaurant/CloseOrder/:order_id', requirePermissions(['register_order_and_print','create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.closeOrder({ ...body, order_id, user, company_id })

        // Limpiar caché de mesas para forzar una recarga fresca
        const tablesCacheKey = `${company_id}:pos_tables`
        await Redis.delete(tablesCacheKey)

        // Limpiar caché de facturas relacionadas con esta compañía
        // Como no tenemos un invoice_id específico, limpiamos usando un patrón
        const invoicePattern = `invoice_data_${company_id}:*`
        await Redis.deletePattern(invoicePattern)

        res.status(201).json(SuccessResponse({
            message: "Pedido cerrado exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Restaurant/ArchiveOrder{/:order_id}', requirePermissions(['see_order_list','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.archiveOrder({ ...body, order_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: "Pedido archivado exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/SaveTable{/:table_id}', requirePermissions(['manage_tables','view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { table_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.saveTable({ ...body, table_id, user, company_id })

        // Limpiar caché de tablas
        const Redis = require('../classes/Redis')
        const cacheKey = `${company_id}:pos_tables`
        await Redis.delete(cacheKey)

        res.status(201).json(SuccessResponse({
            message: Boolean(table_id) ? `Mesa actualizada exitosamente.` : `Mesa guardada exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})



router.post('/SaveTableCategory{/:table_category_id}', requirePermissions(['manage_tables','view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { table_category_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.saveTableCategory({ ...body, table_category_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: Boolean(table_category_id) ? `Categoría de mesa actualizada exitosamente.` : `Categoría de mesa guardada exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTables', requirePermissions(['view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await RestaurantController.findAllTables({ company_id })

        res.status(201).json(SuccessResponse({
            message: `Lista de mesas obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTable/:table_id', requirePermissions(['view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { table_id } = req.params
        const resp = await RestaurantController.findTable({ table_id, company_id })

        res.status(201).json(SuccessResponse({
            message: `Mesa obtenido exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTableCategories', requirePermissions(['view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await RestaurantController.findAllTableCategories({ company_id })

        res.status(201).json(SuccessResponse({
            message: `Lista de categorías de mesas obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTableCategory/:table_category_id', requirePermissions(['view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { table_category_id } = req.params
        const resp = await RestaurantController.findTableCategory({ table_category_id, company_id })

        res.status(201).json(SuccessResponse({
            message: `Categoría de mesa obtenida exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/RegisterFoodStation{/:food_station_id}', requirePermissions(['manage_kitchen','view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { food_station_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RestaurantController.saveFoodStation({ ...body, food_station_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: Boolean(food_station_id) ? `Estación de comida actualizada exitosamente.` : `Estación de comida registrada exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetFoodStations', requirePermissions(['view_restaurant'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await RestaurantController.getAllFoodStations({ company_id })

        res.status(201).json(SuccessResponse({
            message: `Estaciones de comida obtenidas exitosamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


module.exports = router
const { SuccessResponse } = require('../utils/AppResponse')
const RetailController = require('../controllers/InvoicingController/Retail')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/Retail/SaveOrder{/:order_id}', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.saveOrder({ ...body, order_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: Boolean(order_id) ? `El pedido se actualizo exitosamente #P-${resp?.['order_number']}..` : `El pedido se registro exitosamente #P-${resp?.['order_number']}.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/CloseOrder/:order_id', requirePermissions(['register_order_and_print','create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id, apidian_token } = routeLocals(req)
        const resp = await RetailController.closeOrder({ ...body, order_id, user, company_id, apidian_token })

        res.status(201).json(SuccessResponse({
            message: "",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/ArchiveOrder{/:order_id}', requirePermissions(['void_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.archiveOrder({ ...body, order_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: "Pedido archivado exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/Retail/GetOrder/:order_id', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.getOrder({ order_id, user, company_id })

        res.status(200).json(SuccessResponse({
            message: "Pedido obtenido exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// router.get('/Restaurant/GetOrder/:order_id', async (req, res) => {
//     try {
//         const body = req.body
//         const { order_id } = req.params
//         const { user, company_id } = routeLocals(req)
//         const resp = await RestaurantController.getOrder({ ...body, order_id, user, company_id })

//         res.status(201).json(SuccessResponse({
//             message: "Pedido obtenido exitosamente.",
//             payload: resp
//         }))
//     } catch (error) {
//         throw error
//     }
// })

// router.post('/Restaurant/CloseOrder/:order_id', async (req, res) => {
//     try {
//         const body = req.body
//         const { order_id } = req.params
//         const { user, company_id } = routeLocals(req)
//         const resp = await RestaurantController.closeOrder({ ...body, order_id, user, company_id })

//         res.status(201).json(SuccessResponse({
//             message: "",
//             payload: resp
//         }))
//     } catch (error) {
//         throw error
//     }
// })



module.exports = router
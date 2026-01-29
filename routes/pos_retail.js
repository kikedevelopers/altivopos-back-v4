const { SuccessResponse } = require('../utils/AppResponse')
const RetailController = require('../controllers/InvoicingController/Retail')
const EditRemission = require('../controllers/InvoicingController/EditRemission')
const routeLocals = require('../utils/RouteLocals')
const Redis = require('../classes/Redis')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/Retail/SaveOrder{/:order_id}', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.saveOrder({ ...body, order_id, user, company_id })

        // Notificar a otros clientes via socket para que actualicen sus listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_ORDER_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_ORDER_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

        res.status(201).json(SuccessResponse({
            message: Boolean(order_id) ? `El pedido se actualizo exitosamente #P-${resp?.['order_number']}..` : `El pedido se registro exitosamente #P-${resp?.['order_number']}.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/SaveQuote{/:quote_id}', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { quote_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.saveQuote({ ...body, quote_id, user, company_id })

        // Notificar a otros clientes via socket para que actualicen sus listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_QUOTE_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_QUOTE_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

        res.status(201).json(SuccessResponse({
            message: Boolean(quote_id) ? `La cotización se actualizo exitosamente #Q-${resp?.['quote_number']}..` : `La cotización se registro exitosamente #Q-${resp?.['quote_number']}.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/CloseOrder/:order_id', requirePermissions(['register_order_and_print', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { order_id } = req.params
        const { user, company_id, apidian_token } = routeLocals(req)
        const resp = await RetailController.closeOrder({ ...body, order_id, user, company_id, apidian_token })

        // Invalidate POS products cache so subsequent GET /PosProducts returns updated stock
        try {
            const cacheKey = `${company_id}:pos_products`
            await Redis.delete(cacheKey)
        } catch (_) { /* noop */ }

        // Notificar a otros clientes via socket para que actualicen sus listas
        // Al cerrar una orden, se convierte en remisión, así que actualizamos ambas listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_ORDER_LIST' })
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_REMISSION_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_ORDER_LIST y UPDATE_REMISSION_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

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

        // Notificar a otros clientes via socket para que actualicen sus listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_ORDER_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_ORDER_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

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

router.get('/Retail/GetQuote/:quote_id', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { quote_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.getQuote({ quote_id, user, company_id })

        res.status(200).json(SuccessResponse({
            message: "Cotización obtenida exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/ConvertQuoteToOrder/:quote_id', requirePermissions(['register_order', 'create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { quote_id } = req.params
        const { user, company_id } = routeLocals(req)
        const resp = await RetailController.convertQuoteToOrder({ ...body, quote_id, user, company_id })

        res.status(201).json(SuccessResponse({
            message: `Cotización convertida a pedido #P-${resp?.['order_number']}.`,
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

// ==================== RUTAS DE REMISIONES ====================

// Ruta para obtener una remisión para edición
router.get('/Retail/RemissionForEdit/:invoice_id', requirePermissions(['edit_remissions'], { mode: 'any' }), async (req, res) => {
    try {
        const { invoice_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await EditRemission.getRemissionForEdit(invoice_id, company_id)

        res.status(200).json(SuccessResponse({
            message: resp.success ? 'Remisión obtenida exitosamente' : resp.message,
            payload: resp.data,
            canEdit: resp.canEdit
        }))
    } catch (error) {
        throw error
    }
})

// Ruta para editar una factura tipo remisión
router.put('/Retail/EditRemission/:invoice_id', requirePermissions(['edit_remissions'], { mode: 'any' }), async (req, res) => {
    try {
        const { invoice_id } = req.params
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await EditRemission.editRemission({
            invoice_id,
            company_id,
            user_id: user._id,
            user_name: user.name,
            ...body
        })

        // Notificar a otros clientes via socket para que actualicen sus listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_REMISSION_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_REMISSION_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp.data
        }))
    } catch (error) {
        throw error
    }
})

// Ruta para archivar/desarchivar una factura tipo remisión
router.put('/Retail/ArchiveRemission/:invoice_id', requirePermissions(['void_remissions'], { mode: 'any' }), async (req, res) => {
    try {
        const { invoice_id } = req.params
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await EditRemission.archiveRemission({
            invoice_id,
            company_id,
            user_id: user._id,
            user_name: user.name,
            ...body
        })

        // Notificar a otros clientes via socket para que actualicen sus listas
        try {
            if (req.io) {
                req.io.to(`${company_id}`).emit('re_request_data', { code: 'UPDATE_REMISSION_LIST' })
                console.log(`[Socket] Emitido re_request_data UPDATE_REMISSION_LIST a sala ${company_id}`)
            }
        } catch (err) { console.error('[Socket] Error al emitir:', err) }

        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp.data
        }))
    } catch (error) {
        throw error
    }
})

router.post('/Retail/CreateCreditNote', requirePermissions(['create_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id, apidian_token } = routeLocals(req)

        const CreateCreditNote = require('../controllers/InvoicingController/Retail/classes/CreditNote/CreateCreditNote')
        const createCreditNote = new CreateCreditNote({ enable_session_usage: true })

        const resp = await createCreditNote.exec({
            ...body,
            company_id,
            apidian_token,
            user
        })

        res.status(201).json(SuccessResponse({
            message: "Nota de crédito creada exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
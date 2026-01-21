const { SuccessResponse } = require('../utils/AppResponse')
const ProductController = require('../controllers/ProductController')
const routeLocals = require('../utils/RouteLocals')
const upload = require('../utils/multer')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveProduct{/:product_id}', requirePermissions(['create_products','edit_products'], { mode: 'any' }), async (req, res) => { // Crea / Actualiza un producto
    try {
        const body = req.body
        const { product_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await ProductController.SaveProduct({
            ...body,
            product_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(product_id) ? 'Datos del producto actualizados exitosamente.' : 'Producto registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/BulkProductUpload', requirePermissions('import_products'), upload.none(), async (req, res) => { // Procesa un archivo con productos
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await ProductController.BulkProductUpload({
            ...body,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: 'Productos cargados exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProduct/:product_id', requirePermissions('view_products', { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const { product_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await ProductController.GetProduct({
            product_id,
            company_id,
            user,
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(resp?._id) ? 'Producto encontrado.' : 'El producto no existe.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetProducts', requirePermissions('view_products', { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetProducts({
            company_id,
            ...queries,
        })
        res.status(201).json(SuccessResponse({
            message: "Lista de productos obtenida exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ToggleProductPosVisibility/:product_id', requirePermissions(['edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { product_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await ProductController.ToggleProductPosVisibility({
            company_id,
            product_id,
        })

        res.status(201).json(SuccessResponse({
            message: (resp?.show_in_pos === false) ? 'Producto oculto en POS.' : 'Producto visible en POS.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ArchiveProduct{/:product_id}', requirePermissions('edit_products', {mode: 'any'}), async (req, res) => {
    try {
        const { product_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await ProductController.ArchiveProduct({
            company_id,
            product_id,
        })
        res.status(201).json(SuccessResponse({
            message: "Lista de productos obtenida exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Informe de productos (Kardex)
router.get('/GetProductKardex', requirePermissions('view_products', { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetProductKardex({
            company_id,
            ...queries,
        })
        res.status(201).json(SuccessResponse({
            message: "Kardex obtenido exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Reporte de ventas de productos - Resumen agrupado
router.get('/GetSalesSummary', requirePermissions('view_products', { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetSalesSummary({
            company_id,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: "Resumen de ventas obtenido exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Reporte de ventas de productos - Detalle por producto
router.get('/GetProductSalesDetail/:product_id', requirePermissions('view_products', { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const { product_id } = req.params
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetProductSalesDetail({
            company_id,
            product_id,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: "Detalle de ventas obtenido exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Registrar merma de producto
router.post('/RegisterProductWaste', requirePermissions(['edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await ProductController.RegisterProductWaste({
            ...body,
            user_id: user._id,
            company_id
        })
        
        res.status(201).json(SuccessResponse({
            message: 'Merma de producto registrada exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Obtener reporte de mermas
router.get('/WasteReport', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetWasteReport({
            company_id,
            ...queries,
        })
        
        res.status(200).json(SuccessResponse({
            message: 'Reporte de mermas obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Obtener historial de compras de un producto
router.get('/GetProductPurchaseHistory/:product_id', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { product_id } = req.params
        const queries = (req.query || {})
        const { company_id } = routeLocals(req)

        const resp = await ProductController.GetProductPurchaseHistory({
            company_id,
            product_id,
            ...queries,
        })
        
        res.status(200).json(SuccessResponse({
            message: 'Historial de compras obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
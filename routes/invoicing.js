const { SuccessResponse } = require('../utils/AppResponse')
const InvoicingController = require('../controllers/InvoicingController')
const SellerReportsController = require('../controllers/SellerReportsController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get('/InvoiceDetails/:invoice_id', requirePermissions(['view_sales','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const params = req.params
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.invoiceDetails({
            ...params,
            company_id,
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(resp?._id) ? `Detalles de factura obtenidos exitosamente.` : `No se encontraron detalles de factura.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CompanySellers', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await SellerReportsController.listCompanySellers({ company_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.length || 0) > 0 ? 'Listado de vendedores obtenido' : 'No se encontraron vendedores',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/SellerSalesReport', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await SellerReportsController.sellerSalesReport({
            ...queries,
            company_id,
        })
        res.status(200).json(SuccessResponse({
            message: 'Reporte de Ventas por vendedor obtenido',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CreditReport', requirePermissions(['view_reports','view_credits'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.creditReport({
            ...queries,
            company_id,
        })
        
        const hasResults = resp?.invoices && resp.invoices.length > 0;
        res.status(200).json(SuccessResponse({
            message: hasResults ? `Reporte de crédito obtenido` : `No se encontró un reporte`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CustomerCreditSummary/:customer_id', requirePermissions(['view_sales','view_credits'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerCreditSummary({
            customer_id,
            company_id,
        })
        
        res.status(200).json(SuccessResponse({
            message: `Resumen de créditos del cliente obtenido`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CustomerPurchaseReport', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerPurchaseReport({
            ...queries,
            company_id,
        })
        
        const hasResults = resp?.customers && resp.customers.length > 0;
        res.status(200).json(SuccessResponse({
            message: hasResults ? `Reporte de historial de compras por cliente obtenido` : `No se encontraron clientes con compras`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CustomerPurchaseDetail/:customer_id', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerPurchaseDetail({
            customer_id,
            ...queries,
            company_id,
        })
        
        const hasResults = resp?.products && resp.products.length > 0;
        res.status(200).json(SuccessResponse({
            message: hasResults ? `Historial de productos comprados por el cliente obtenido` : `No se encontraron productos comprados por este cliente`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
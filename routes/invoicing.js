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
            message: Boolean(resp?._id) ? `Detalles de la factura obtenidos exitosamente.` : `No se encontraron detalles de factura.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CreditNoteDetails/:credit_note_id', requirePermissions(['view_sales','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { credit_note_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.creditNoteDetails({
            credit_note_id,
            company_id,
        })
        res.status(200).json(SuccessResponse({
            message: resp?._id ? 'Detalles de nota de crédito obtenidos exitosamente.' : 'No se encontró la nota de crédito.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// ==================== REPORTE DE SEGUIMIENTO DE CLIENTES ====================

// Resumen por cliente: frecuencia, periodicidad, total, profit, margen, y clasificaciones
router.get('/CustomerTrackingReport', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerTrackingReport({
            ...queries,
            company_id,
        })
        const hasResults = Array.isArray(resp?.customers) && resp.customers.length > 0
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
        res.status(200).json(SuccessResponse({
            message: hasResults ? 'Reporte de seguimiento obtenido' : 'No se encontraron clientes en el periodo',
            payload: resp
        }))
    } catch (error) { throw error }
})

// Subreporte: productos comprados por cliente
router.get('/CustomerTrackingProducts/:customer_id', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerTrackingProducts({
            customer_id,
            ...queries,
            company_id,
        })
        const hasResults = Array.isArray(resp?.products) && resp.products.length > 0
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
        res.status(200).json(SuccessResponse({
            message: hasResults ? 'Productos comprados por el cliente obtenidos' : 'No se encontraron productos para el cliente en el periodo',
            payload: resp
        }))
    } catch (error) { throw error }
})

// Subreporte: historial de compras por cliente
router.get('/CustomerTrackingHistory/:customer_id', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.customerTrackingHistory({
            customer_id,
            ...queries,
            company_id,
        })
        const hasResults = Array.isArray(resp?.invoices) && resp.invoices.length > 0
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
        res.status(200).json(SuccessResponse({
            message: hasResults ? 'Historial de compras del cliente obtenido' : 'No se encontraron compras para el cliente en el periodo',
            payload: resp
        }))
    } catch (error) { throw error }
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

router.get('/BranchCashReport', requirePermissions(['view_reports','view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.branchCashReport({
            ...queries,
            company_id,
        })

        const hasResults = resp?.invoices && resp.invoices.length > 0;
        res.status(200).json(SuccessResponse({
            message: hasResults ? `Reporte de ventas a sucursales (contado) obtenido` : `No se encontró un reporte`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/BranchCreditReport', requirePermissions(['view_reports','view_credits'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.branchCreditReport({
            ...queries,
            company_id,
        })

        const hasResults = resp?.invoices && resp.invoices.length > 0;
        res.status(200).json(SuccessResponse({
            message: hasResults ? `Reporte de ventas a sucursales (crédito) obtenido` : `No se encontró un reporte`,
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

// ==================== RECALCULAR BALANCES DE FACTURAS ====================
router.post('/RecalculateInvoiceBalances', requirePermissions(['configure_system'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { invoice_id } = req.body

        const RecalculateInvoiceBalances = require('../controllers/InvoicingController/classes/RecalculateInvoiceBalances')
        const recalculate = new RecalculateInvoiceBalances()
        
        const resp = await recalculate.exec({
            company_id,
            invoice_id
        })
        
        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// ==================== ADMIN: CORRECCIÓN DE BALANCES NEGATIVOS ====================
router.post('/FixNegativeBalanceCredits', requirePermissions(['admin'], { mode: 'all' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.fixNegativeBalanceCredits({
            company_id,
        })

        res.status(200).json(SuccessResponse({
            message: resp.fixed > 0 
                ? `Se corrigieron ${resp.fixed} facturas con balance negativo.` 
                : 'No se encontraron facturas con balance negativo que corregir.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// ==================== ADMIN: SINCRONIZAR BALANCES DE CLIENTES ====================
router.post('/SyncCustomerBalances', requirePermissions(['admin'], { mode: 'all' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const { customer_id } = (req.body || {})

        const SyncCustomerBalances = require('../controllers/InvoicingController/classes/SyncCustomerBalances')
        const resp = await SyncCustomerBalances.exec({ company_id, customer_id })

        res.status(200).json(SuccessResponse({
            message: resp.updated > 0
                ? `Se sincronizaron ${resp.updated} balances de clientes.`
                : 'Todos los balances de clientes están correctos.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
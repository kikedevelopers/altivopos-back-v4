const { SuccessResponse } = require('../utils/AppResponse')
const InvoicingController = require('../controllers/InvoicingController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.get('/InvoiceDetails/:invoice_id', async (req, res) => {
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

router.get('/SalesReport', async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)

        const resp = await InvoicingController.salesReport({
            ...queries,
            company_id,
        })
        res.status(201).json(SuccessResponse({
            message: ((resp??[]).length >= 1) ? `Reporte de venta obtenido` : `No se encontró un reporte`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/CreditReport', async (req, res) => {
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

module.exports = router
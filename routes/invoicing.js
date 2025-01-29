const { SuccessResponse } = require('../utils/AppResponse')
const InvoicingController = require('../controllers/InvoicingController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.post('/SaveInvoice', async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await InvoicingController.SaveInvoice({
            ...body,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: `Pedido #${resp?.order_number} registrado satisfactoriamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/CloseOrder/:order_id', async (req, res) => {
    try {
        const params = req.params
        const body = req.body
        const { user, company_id, apidian_token } = routeLocals(req)

        const resp = await InvoicingController.CloseOrder({
            ...params,
            ...body,
            user,
            company_id,
            apidian_token
        })
        res.status(201).json(SuccessResponse({
            message: `Pedido #${resp?.order_number} registrado satisfactoriamente.`,
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
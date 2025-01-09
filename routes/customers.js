const { SuccessResponse } = require('../utils/AppResponse')
const CustomerController = require('../controllers/CustomerController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.post('/SaveCustomer{/:customer_id}', async (req, res) => {
    try {
        const body = req.body
        const { customer_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await CustomerController.SaveCustomer({
            ...body,
            customer_id,
            user,
            company_id
        })
        res.status(200).json(SuccessResponse({
            message: 'Cliente registrado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
const { SuccessResponse } = require('../utils/AppResponse')
const VariableExpenseController = require('../controllers/VariableExpenseController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.post('/SaveExpense', async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await VariableExpenseController.saveExpense({
            ...body,
            user,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: 'Gasto registrado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetVariableExpenses', async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const queries = req.query

        const resp = await VariableExpenseController.getExpenses({
            user,
            company_id,
            ...queries,
        })

        res.status(201).json(SuccessResponse({
            message: 'Gastos generales obtenidos exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

module.exports = router
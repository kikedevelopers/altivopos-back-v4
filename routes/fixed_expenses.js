const routeLocals = require('../utils/RouteLocals')
const { SuccessResponse } = require('../utils/AppResponse')
const { requirePermissions } = require('../middlewares/AccessControl')
const FixedExpenseController = require('../controllers/FixedExpenseController')

const router = require('express').Router()

// Crear / actualizar gasto fijo
router.post(['/SaveFixedExpense', '/SaveFixedExpense/:fixed_expense_id'], requirePermissions(['manage_cash', 'register_expenses'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { fixed_expense_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await FixedExpenseController.SaveFixedExpense({
            ...body,
            fixed_expense_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(fixed_expense_id) ? 'Gasto fijo actualizado exitosamente.' : 'Gasto fijo registrado exitosamente.',
            payload: resp
        }))
    } catch (error) { throw error }
})

// Listar gastos fijos
router.get('/GetFixedExpenses', requirePermissions(['manage_cash', 'register_expenses', 'view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const queries = req.query
        const { company_id } = routeLocals(req)
        const resp = await FixedExpenseController.GetAllFixedExpenses({ company_id, ...queries })
        res.status(200).json(SuccessResponse({ message: 'Gastos fijos obtenidos exitosamente.', payload: resp }))
    } catch (error) { throw error }
})

// Obtener gasto fijo
router.get('/GetFixedExpense/:fixed_expense_id', requirePermissions(['manage_cash', 'register_expenses', 'view_sales'], { mode: 'any' }), async (req, res) => {
    try {
        const { fixed_expense_id } = req.params
        const { company_id } = routeLocals(req)
        const resp = await FixedExpenseController.GetFixedExpense({ company_id, fixed_expense_id })
        res.status(200).json(SuccessResponse({ message: 'Gasto fijo obtenido exitosamente.', payload: resp }))
    } catch (error) { throw error }
})

// Alternar estado archivado
router.post('/ArchiveFixedExpense/:fixed_expense_id', requirePermissions(['manage_cash', 'register_expenses'], { mode: 'any' }), async (req, res) => {
    try {
        const { fixed_expense_id } = req.params
        const { company_id } = routeLocals(req)
        const resp = await FixedExpenseController.ArchivedFixedExpense({ company_id, fixed_expense_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Gasto fijo archivado exitosamente' : 'Gasto fijo recuperado exitosamente',
            payload: resp
        }))
    } catch (error) { throw error }
})

// Pagar gasto fijo (crea un gasto variable)
router.post('/PayFixedExpense', requirePermissions(['manage_cash', 'register_expenses'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)
        const resp = await FixedExpenseController.PayFixedExpense({ ...body, user, company_id })
        res.status(201).json(SuccessResponse({ message: 'Gasto fijo pagado exitosamente.', payload: resp }))
    } catch (error) { throw error }
})

module.exports = router

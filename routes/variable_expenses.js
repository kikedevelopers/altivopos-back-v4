const { SuccessResponse } = require('../utils/AppResponse')
const VariableExpenseController = require('../controllers/VariableExpenseController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveExpense', requirePermissions(['register_expenses','manage_cash'], { mode: 'any' }), async (req, res) => {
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

router.post('/UpdateExpense', requirePermissions(['register_expenses','manage_cash'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id, is_employee, user_type } = routeLocals(req)
        const safeUser = user ? { ...user, full_name: (user?.full_name || user?.name || user?.fullName || '').toString() } : user
        const role_privileges = req?.locals?.role_privileges || null

        const isAdminLike = (!is_employee && ['super','admin','development'].includes(user_type)) || role_privileges === 'all'

        const resp = await VariableExpenseController.updateExpense({
            ...body,
            user: safeUser,
            company_id,
            is_admin_like: isAdminLike,
        })

        res.status(201).json(SuccessResponse({
            message: 'Gasto actualizado exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetVariableExpenses', requirePermissions(['view_finances','view_reports'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id, is_employee, user_type } = routeLocals(req)
        const role_privileges = req?.locals?.role_privileges || null
        const queries = req.query

        const isAdminLike = (!is_employee && ['super','admin','development'].includes(user_type)) || role_privileges === 'all'

        // Si no se proporcionan fechas, usar últimos 7 días por defecto
        const dayjs = require('dayjs')
        const hasDateFilter = queries?.min_date || queries?.max_date
        const defaultMinDate = hasDateFilter ? queries.min_date : dayjs().subtract(6, 'days').format('DD-MM-YYYY')
        const defaultMaxDate = hasDateFilter ? queries.max_date : dayjs().format('DD-MM-YYYY')

        const resp = await VariableExpenseController.getExpenses({
            user,
            company_id,
            ...queries,
            min_date: defaultMinDate,
            max_date: defaultMaxDate,
            filter_user_id: isAdminLike ? null : user?._id,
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
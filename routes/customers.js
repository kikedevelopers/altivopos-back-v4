const { SuccessResponse } = require('../utils/AppResponse')
const CustomerController = require('../controllers/CustomerController')
const routeLocals = require('../utils/RouteLocals')
const Redis = require('../classes/Redis')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveCustomer{/:customer_id}', requirePermissions(['create_customers','edit_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { customer_id } = req.params
        const { user, company_id, permissions } = routeLocals(req)

        // Validar permiso para configurar crédito si se está modificando has_credit_enabled o credit_limit
        const isCreditConfigChanged = body.hasOwnProperty('has_credit_enabled') || body.hasOwnProperty('credit_limit')
        if (isCreditConfigChanged) {
            const hasPermission = permissions?.has('configure_customer_credit')
            const userType = user?.user_type
            const isEmployee = Boolean(user?.is_employee)
            const canBypass = !isEmployee && ['super', 'admin', 'development'].includes(userType)
            
            if (!hasPermission && !canBypass) {
                const HttpError = require('../classes/HttpError')
                throw new HttpError('No tiene permisos para configurar crédito en clientes.', 403, 'FORBIDDEN')
            }
        }

        const resp = await CustomerController.SaveCustomer({
            ...body,
            customer_id,
            user,
            company_id
        })

        await Redis.delete(`${company_id}:pos_customers`)
        res.status(201).json(SuccessResponse({
            message: Boolean(customer_id) ? 'Datos del cliente actualizados exitosamente.' : 'Cliente registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetCustomers', requirePermissions(['view_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const queries = req.query
        const resp = await CustomerController.GetCustomers({ company_id, ...queries })
        res.status(200).json(SuccessResponse({
            message: 'Lista de clientes obtenida exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetCustomer/:customer_id', requirePermissions(['view_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await CustomerController.GetCustomer({ company_id, customer_id })
        res.status(200).json(SuccessResponse({
            message: 'Cliente obtenido exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangeCustomerStatus/:customer_id', requirePermissions(['edit_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { customer_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await CustomerController.ChangeCustomerStatus({ company_id, customer_id })

        await Redis.delete(`${company_id}:pos_customers`)
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Cliente archivado exitosamente' : 'Cliente recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ImportCustomers', requirePermissions(['create_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await CustomerController.ImportCustomers({
            data: body.data,
            company_id,
            user
        })

        await Redis.delete(`${company_id}:pos_customers`)
        res.status(201).json(SuccessResponse({
            message: 'Clientes importados exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/ExportCustomers', requirePermissions(['view_customers'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)

        const resp = await CustomerController.ExportCustomers({ company_id })

        res.status(200).json(SuccessResponse({
            message: 'Clientes exportados exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
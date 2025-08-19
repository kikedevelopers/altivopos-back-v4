const routeLocals = require('../utils/RouteLocals')
const { SuccessResponse } = require('../utils/AppResponse')
const EmployeeController = require('../controllers/EmployeesController')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveEmployee{/:employee_id}', requirePermissions(['create_users','edit_users'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { employee_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeController.SaveEmployees({
            ...body,
            employee_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(employee_id) ? 'Datos del empleado actualizados exitosamente.' : 'Empleado registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetEmployees', requirePermissions(['view_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await EmployeeController.GetEmployees({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Empleados obtenidos exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetEmployee/{:employee_id}', requirePermissions(['view_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { employee_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await EmployeeController.GetEmployee({ company_id, employee_id })
        res.status(200).json(SuccessResponse({
            message: 'Empleado obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetEmployeePos', requirePermissions(['view_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await EmployeeController.GetEmployeePos({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Empleados obtenidos exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangeEmployeeStatus/{:employee_id}', requirePermissions(['edit_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { employee_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await EmployeeController.ChangeEmployees({ company_id, employee_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Empleado archivado exitosamente' : 'Empleado recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router;

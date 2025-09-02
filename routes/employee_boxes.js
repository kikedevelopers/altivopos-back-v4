const { SuccessResponse } = require('../utils/AppResponse')
const EmployeeBoxController = require('../controllers/EmployeeBoxController')
const routeLocals = require('../utils/RouteLocals')
const upload = require('../utils/multer')
const { requirePermissions } = require('../middlewares/AccessControl')

const router = require('express').Router()

// POST /create - Crear nueva caja de empleado
router.post('/create', requirePermissions('manage_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeBoxController.CreateEmployeeBox({
            ...body,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: 'Caja de empleado creada exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// GET /get-all - Obtener cajas de empleados (con lógica de permisos)
router.get('/get-all', requirePermissions(['view_employee_box', 'view_all_employee_boxes'], { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { user, company_id } = routeLocals(req)
        const permissions = req.locals?.permissions || new Set()

        const resp = await EmployeeBoxController.GetEmployeeBoxes({
            company_id,
            user,
            permissions,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: "Lista de cajas de empleados obtenida exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// GET /get/:id - Obtener caja específica
router.get('/get/:box_id', requirePermissions(['view_employee_box', 'view_all_employee_boxes'], { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const { box_id } = req.params
        const queries = (req.query || {})
        const { user, company_id } = routeLocals(req)
        const permissions = req.locals?.permissions || new Set()

        const resp = await EmployeeBoxController.GetEmployeeBox({
            box_id,
            company_id,
            user,
            permissions,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: Boolean(resp?._id) ? 'Caja encontrada.' : 'La caja no existe.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// PUT /update/:id - Actualizar caja
router.put('/update/:box_id', requirePermissions('manage_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const body = req.body
        const { box_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeBoxController.UpdateEmployeeBox({
            ...body,
            box_id,
            user,
            company_id
        })
        res.status(200).json(SuccessResponse({
            message: 'Caja actualizada exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// DELETE /delete/:id - Soft delete caja
router.delete('/delete/:box_id', requirePermissions('manage_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const { box_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeBoxController.DeleteEmployeeBox({
            box_id,
            user,
            company_id
        })
        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp.box
        }))
    } catch (error) {
        throw error
    }
})

// POST /assign-employee - Asignar empleado a caja
router.post('/assign-employee', requirePermissions('manage_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeBoxController.AssignEmployeeToBox({
            ...body,
            user,
            company_id
        })
        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp.box
        }))
    } catch (error) {
        throw error
    }
})

// GET /get-movements/:id - Obtener movimientos de caja
router.get('/get-movements/:box_id', requirePermissions(['view_employee_box', 'view_all_employee_boxes'], { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const { box_id } = req.params
        const queries = (req.query || {})
        const { user, company_id } = routeLocals(req)
        const permissions = req.locals?.permissions || new Set()

        const resp = await EmployeeBoxController.GetBoxMovements({
            box_id,
            company_id,
            user,
            permissions,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: "Movimientos de caja obtenidos exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// GET /get-all-companies - Para usuarios sin empresa
router.get('/get-all-companies', requirePermissions('view_all_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const queries = (req.query || {})
        const { user } = routeLocals(req)

        const resp = await EmployeeBoxController.GetAllCompaniesBoxes({
            user,
            ...queries,
        })
        res.status(200).json(SuccessResponse({
            message: "Datos de todas las empresas obtenidos exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// POST /create-movement - Crear movimiento de caja (llama a MovementsController)
router.post('/create-movement', requirePermissions(['create_employee_box_transactions', 'create_any_box_transactions'], { mode: 'any' }), upload.none(), async (req, res) => {
    try {
        const body = req.body
        const { user, company_id } = routeLocals(req)
        const permissions = req.locals?.permissions || new Set()

        // Validar que el movimiento sea para una caja de empleado
        if (body.entity_type !== 'EmployeeBox') {
            throw new Error('El tipo de entidad debe ser EmployeeBox para este endpoint.')
        }

        // Llamar al FinancialManagementController existente con método específico para cajas de empleados
        const FinancialManagementController = require('../controllers/FinancialManagementController')
        const resp = await FinancialManagementController.RegisterEmployeeBoxMovement({
            ...body,
            user,
            company_id,
            permissions
        })
        
        res.status(201).json(SuccessResponse({
            message: 'Movimiento de caja creado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// POST /change-status/:id - Cambiar estado de caja (soft delete)
router.post('/change-status/:box_id', requirePermissions('manage_employee_boxes'), upload.none(), async (req, res) => {
    try {
        const { box_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await EmployeeBoxController.ChangeEmployeeBoxStatus({
            box_id,
            user,
            company_id
        })
        res.status(200).json(SuccessResponse({
            message: resp.message,
            payload: resp.box
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router

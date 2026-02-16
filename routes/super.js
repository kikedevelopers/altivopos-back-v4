const SuperController = require('../controllers/SuperController')
const { SuccessResponse } = require('../utils/AppResponse')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get('/GetBusinessOwners', requirePermissions('configure_system', { mode: 'any' }), async (req, res) => {
    try {
        const resp = await SuperController.GetBusinessOwners()
        res.status(200).json(SuccessResponse({
            message: 'Lista de administradores obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/UpdateChurnRisk/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const { low_max_days, medium_min_days, high_min_days } = (req.body || {})
        const resp = await SuperController.UpdateChurnRisk({ company_id, low_max_days, medium_min_days, high_min_days })
        res.status(200).json(SuccessResponse({
            message: 'Parámetros de riesgo de churn actualizados.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPointOfSaleTypes', requirePermissions('configure_system', { mode: 'any' }), async (req, res) => {
    try {
        const resp = await SuperController.GetPointOfSaleTypes()
        res.status(200).json(SuccessResponse({
            message: 'Lista de tipos de punto de venta obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetConfigCompany/:company_id', requirePermissions('configure_system', { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = req.params
        const { include_data } = req.query
        const resp = await SuperController.GetConfigCompany({ company_id, include_data })
        res.status(200).json(SuccessResponse({
            message: 'Configuración del negocio obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/UpdateCompanyPointOfSaleType/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const { type_point_of_sale } = req.body
        const io = req.io
        const routeLocals = require('../utils/RouteLocals')
        const { user } = routeLocals(req)
        const resp = await SuperController.UpdateCompanyPointOfSaleType({ company_id, type_point_of_sale, io, user })
        res.status(200).json(SuccessResponse({
            message: 'Tipo de punto de venta del negocio actualizado.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ToggleElectronicBillingMode/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const resp = await SuperController.toggleElectronicBillingMode({ company_id })
        res.status(200).json(SuccessResponse({
            message: Boolean(resp?.is_electronic_billing_active) ? 'Facturación electronica habilitada' : 'Facturación electronica deshabilitada.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/UpdateEnforceCustomerCredit/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const { enforce_customer_credit } = (req.body || {})
        const resp = await SuperController.UpdateEnforceCustomerCredit({ company_id, enforce_customer_credit })
        res.status(200).json(SuccessResponse({
            message: Boolean(resp?.enforce_customer_credit) ? 'Crédito por cliente habilitado y exigido.' : 'Crédito libre sin exigir configuración por cliente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/UpdateTipPercentage/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const { tip_percentage } = (req.body || {})
        const resp = await SuperController.UpdateTipPercentage({ company_id, tip_percentage })
        res.status(200).json(SuccessResponse({
            message: 'Porcentaje de propina actualizado.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/SaveAdminAccount', requirePermissions('configure_system'), async (req, res) => {
    try {
        const body = req.body
        const resp = await SuperController.saveAdminAccount({ ...body, })
        res.status(200).json(SuccessResponse({
            message: (Boolean(resp) === true) ? 'Cuenta de administrador creada exitosamente.' : 'Error al crear la cuenta de administrador.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/CreateDataBackup', requirePermissions('configure_system'), async (req, res) => {
    try {
        const resp = await SuperController.createDataBackup()
        res.status(200).json(SuccessResponse({
            message: "Respaldo de datos creado exitosamente.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})
router.get('/GetDataBaseBackups', requirePermissions('configure_system', { mode: 'any' }), async (req, res) => {
    try {
        const resp = await SuperController.getDataBaseBackups()
        res.status(200).json(SuccessResponse({
            message: ((resp || []).length > 0) ? "Respaldos de datos obtenidos exitosamente." : "No hay respaldos de datos.",
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Archivar compañía y datos relacionados (solo super admin)
router.post('/ArchiveCompany/:company_id', requirePermissions('configure_system'), async (req, res) => {
    try {
        const { company_id } = req.params
        const routeLocals = require('../utils/RouteLocals')
        const { user } = routeLocals(req)

        const resp = await SuperController.archiveCompanyCascade({ company_id, user })
        res.status(200).json(SuccessResponse({
            message: 'Compañía archivada exitosamente (cascada).',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
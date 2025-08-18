const { SuccessResponse, ErrorResponse } = require('../utils/AppResponse')
const UtilController = require('../controllers/UtilController')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get('/GetCountries{/:country_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { country_id } = req.params
        const resp = await UtilController.GetCountries({ country_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de países obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetDepartments{/:department_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { department_id } = req.params
        const { country_id } = req.query
        const resp = await UtilController.GetDepartments({ country_id, department_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de departamentos obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetMunicipalities{/:municipality_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { municipality_id } = req.params
        const { department_id } = req.query
        const resp = await UtilController.GetMunicipalities({ department_id, municipality_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de municipios obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTypeDocumentIdentifications{/:type_document_identification_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { type_document_identification_id } = req.params
        const resp = await UtilController.GetTypeDocumentIdentifications({ type_document_identification_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de tipos de documento de identidad obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTypeLiabilities{/:type_liabilities_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { type_liabilities_id } = req.params
        const resp = await UtilController.GetTypeLiabilities({ type_liabilities_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de obligaciones tributarias obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTypeOrganizations{/:type_organization_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { type_organization_id } = req.params
        const resp = await UtilController.GetTypeOrganizations({ type_organization_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de tipos de organización obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTypeRegimes{/:type_regime_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { type_regime_id } = req.params
        const resp = await UtilController.GetTypeRegimes({ type_regime_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de tipos de organización obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetTypesPayment{/:type_payment_id}', requirePermissions(['view_dashboard'], { mode: 'any' }), async (req, res) => {
    try {
        const { type_payment_id } = req.params
        const resp = await UtilController.GetTypesPayment({ type_payment_id })
        res.status(200).json(SuccessResponse({
            message: 'Lista de tipos de pagos obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})


module.exports = router
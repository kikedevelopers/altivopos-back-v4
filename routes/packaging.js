const { SuccessResponse } = require('../utils/AppResponse')
const PackagingController = require('../controllers/PackagingController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')


router.post('/SavePackaging{/:packaging_id}', requirePermissions(['create_products','edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { packaging_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await PackagingController.SavePackaging({
            ...body,
            packaging_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(packaging_id) ? 'Datos del embalaje actualizados exitosamente.' : 'Embalaje registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetPackaging', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { archived } = req.query
        const { company_id } = routeLocals(req)

        const resp = await PackagingController.GetPackaging({
            company_id,
            archived
        })
        res.status(200).json(SuccessResponse({
            message: 'Listado de embalajes obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangePackagingStatus/{:packaging_id}', requirePermissions(['edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { packaging_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await PackagingController.ChangePackaging({ company_id, packaging_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Embalaje archivado exitosamente' : 'Embalaje recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
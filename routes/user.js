const { SuccessResponse } = require('../utils/AppResponse')
const UserController = require('../controllers/UserController')
const routeLocals = require('../utils/RouteLocals')
const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.get('/SessionInfo', async (req, res) => {
    try {
        const { user } = (req?.locals || {})

        const resp = await UserController.SessionInfo({ user_id: user._id })
        res.status(200).json(SuccessResponse({
            message: 'Información de sesión obtenida exitosamente',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/MyInfo', async (req, res) => {
    try {
        const { user } = routeLocals(req)

        const resp = await UserController.MyInfo({ user_id: user._id })
        res.status(200).json(SuccessResponse({
            message: 'Información de usuario obtenida exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/EditUser/:user_id', requirePermissions(['edit_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { user_id } = req.params
        const body = req.body

        const resp = await UserController.EditUser({ user_id, ...body })
        res.status(200).json(SuccessResponse({
            message: 'Usuario editado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangePassword/:user_id', async (req, res) => {
    try {
        const { user_id } = req.params
        const body = req.body

        const resp = await UserController.ChangePassword({ user_id, ...body })
        res.status(200).json(SuccessResponse({
            message: 'Contraseña cambiada exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Listar usuarios de la compañía con balance (para caja de usuario)
router.get('/CompanyUsers', requirePermissions(['view_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const payload = await UserController.CompanyUsers({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Usuarios obtenidos exitosamente',
            payload
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
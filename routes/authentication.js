const { SuccessResponse, ErrorResponse } = require('../utils/AppResponse')
const AuthenticationController = require('../controllers/AuthenticationController')
const securityStrategy = require('../middlewares/SecurityStrategy')

const router = require('express').Router()

router.post('/RegisterAdmin', async (req, res) => {
    try {
        const body = req.body
        const resp = await AuthenticationController.RegisterAdmin(body)
        res.status(200).json(SuccessResponse({
            message: 'Usuario registrado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/StartSession', async (req, res) => {
    try {
        const body = req.body
        const resp = await AuthenticationController.StartSession(body)
        res.status(200).json(SuccessResponse({
            message: 'Sesión iniciada exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

// Endpoint para cerrar sesión
router.post('/EndSession', securityStrategy, async (req, res) => {
    try {
        const { user } = req.locals
        const resp = await AuthenticationController.EndSession({ user_id: user._id })
        res.status(200).json(SuccessResponse({
            message: 'Sesión cerrada exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
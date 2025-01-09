const { SuccessResponse } = require('../utils/AppResponse')
const UserController = require('../controllers/UserController')

const router = require('express').Router()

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

module.exports = router
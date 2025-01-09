const { SuccessResponse } = require('../utils/AppResponse')

const router = require('express').Router()

router.post('/RegisterCustomer', async (req, res) => {
    try {
        const body = req.body
        // const resp = await AuthenticationController.RegisterAdmin(body)
        res.status(200).json(SuccessResponse({
            message: 'Usuario registrado exitosamente',
            payload: null
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router
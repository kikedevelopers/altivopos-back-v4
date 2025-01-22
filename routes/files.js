const { SuccessResponse } = require('../utils/AppResponse')
const FileController = require('../controllers/FileController')
// const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

router.get('/image/:image_id', async (req, res) => {
    try {
        const body = req.body
        const { image_id } = req.params
        await FileController.GetPublicImage({ image_id, res })
    } catch (error) {
        throw error
    }
})

module.exports = router
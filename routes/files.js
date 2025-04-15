const { SuccessResponse } = require('../utils/AppResponse')
const FileController = require('../controllers/FileController')
// const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()

/**
 * @route GET /api/files/:image_id
 * @description Obtiene una imagen pública por su ID
 */
router.get('/file/:image_id', async (req, res) => {
    try {
        const { image_id } = req.params
        await FileController.GetPublicImage({ image_id, res })
    } catch (error) {
        console.error('Error al obtener imagen:', error)
        res.status(500).json({ 
            success: false, 
            message: 'Error al obtener la imagen',
            error: error.message
        })
    }
})

/**
 * @route GET /api/files/:image_id/thumbnail
 * @description Obtiene la miniatura de una imagen por su ID
 */
router.get('/file/:image_id/thumbnail', async (req, res) => {
    try {
        const { image_id } = req.params
        await FileController.GetThumbnail({ image_id, res })
    } catch (error) {
        console.error('Error al obtener miniatura:', error)
        res.status(500).json({ 
            success: false, 
            message: 'Error al obtener la miniatura',
            error: error.message
        })
    }
})

/**
 * @route GET /api/files/:image_id/metadata
 * @description Obtiene los metadatos de una imagen por su ID
 */
router.get('/file/:image_id/metadata', async (req, res) => {
    try {
        const { image_id } = req.params
        const metadata = await FileController.GetImageMetadata({ image_id })
        return res.json(new SuccessResponse(metadata))
    } catch (error) {
        console.error('Error al obtener metadatos:', error)
        res.status(error.statusCode || 500).json({ 
            success: false, 
            message: error.message || 'Error al obtener los metadatos',
            code: error.errorCode || 'INTERNAL_SERVER_ERROR'
        })
    }
})

// Mantener ruta legacy para compatibilidad
router.get('/image/:image_id', async (req, res) => {
    try {
        const { image_id } = req.params
        await FileController.GetPublicImage({ image_id, res })
    } catch (error) {
        console.error('Error al obtener imagen (legacy):', error)
        res.status(500).json({ 
            success: false, 
            message: 'Error al obtener la imagen',
            error: error.message
        })
    }
})

module.exports = router
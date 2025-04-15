module.exports = class File {
    #mongoose = require('mongoose');
    #HttpError = require('../../../classes/HttpError');
    #cache = new Map(); // Cache para imágenes frecuentemente accedidas
    #CACHE_EXPIRY = 10 * 60 * 1000; // 10 minutos en milisegundos

    constructor() {
        // Inicialización del controlador
    }

    /**
     * Método principal para obtener una imagen pública
     * @param {Object} options - Opciones para obtener la imagen
     * @param {string} options.image_id - ID de la imagen a obtener
     * @param {Object} options.res - Objeto response de Express
     * @returns {Promise<void>} - Envía la imagen directamente a través del response
     */
    async GetPublicImage({ image_id, res }) {
        try {
            if (!image_id || !this.#mongoose.Types.ObjectId.isValid(image_id)) {
                throw new this.#HttpError('ID de imagen inválido', 400, 'INVALID_IMAGE_ID');
            }
            
            // Leer archivo del bucket y enviarlo al response
            const { FSBucket } = require('../../../database/FSBucket');
            const bucket = FSBucket();
            
            // Buscar archivo en GridFS
            const file = await bucket.find({ 
                _id: new this.#mongoose.Types.ObjectId(image_id) 
            }).toArray();
            
            if (!file || file.length === 0) {
                throw new this.#HttpError('Imagen no encontrada', 404, 'IMAGE_NOT_FOUND');
            }
            
            // Configurar encabezados de respuesta para navegadores e caché HTTP
            res.set({
                'Content-Type': file[0].contentType,
                'Content-Disposition': `inline; filename="${file[0].filename}"`,
                'Cache-Control': 'public, max-age=86400', // Caché por 24 horas
                'ETag': `"${file[0]._id.toString()}"`,
            });
            
            // Enviar archivo como stream
            const downloadStream = bucket.openDownloadStream(new this.#mongoose.Types.ObjectId(image_id));
            downloadStream.pipe(res);
        } catch (error) {
            // Si es un error HTTP personalizado, lo enviamos directamente
            if (error.name === 'HttpError') {
                res.status(error.statusCode).json({
                    success: false,
                    message: error.message,
                    code: error.errorCode
                });
            } else {
                // Error genérico
                res.status(500).json({
                    success: false,
                    message: 'Error al obtener la imagen',
                    error: error.message
                });
            }
        }
    }

    /**
     * Obtiene una miniatura de imagen por su ID
     * @param {Object} options - Opciones para obtener la miniatura
     * @param {string} options.image_id - ID de la imagen original
     * @param {Object} options.res - Objeto response de Express
     * @returns {Promise<void>} - Envía la miniatura directamente a través del response
     */
    async GetThumbnail({ image_id, res }) {
        try {
            if (!image_id || !this.#mongoose.Types.ObjectId.isValid(image_id)) {
                throw new this.#HttpError('ID de imagen inválido', 400, 'INVALID_IMAGE_ID');
            }
            
            // Verificar si la miniatura está en caché
            const cacheKey = `thumb_${image_id}`;
            if (this.#cache.has(cacheKey)) {
                const cachedData = this.#cache.get(cacheKey);
                // Verificar si el caché sigue siendo válido
                if (Date.now() - cachedData.timestamp < this.#CACHE_EXPIRY) {
                    console.log(`[Cache hit] Miniatura: ${image_id}`);
                    res.set({
                        'Content-Type': cachedData.contentType,
                        'Content-Disposition': `inline; filename="${cachedData.filename}"`,
                        'Cache-Control': 'public, max-age=86400',
                        'ETag': `"${cachedData.etag}"`,
                        'X-Cache': 'HIT'
                    });
                    return cachedData.downloadStream.pipe(res);
                } else {
                    // Eliminar caché expirado
                    this.#cache.delete(cacheKey);
                }
            }
            
            // Buscar la miniatura basada en el ID de la imagen original
            const { FSBucket } = require('../../../database/FSBucket');
            const bucket = FSBucket();
            
            // Primero intentamos encontrar una miniatura dedicada
            const thumbnailQuery = {
                'metadata.isThumb': true,
                'metadata.originalFileId': new this.#mongoose.Types.ObjectId(image_id)
            };
            
            let thumbnailFiles = await bucket.find(thumbnailQuery).toArray();
            
            // Si no existe una miniatura dedicada, buscamos la imagen original
            if (!thumbnailFiles || thumbnailFiles.length === 0) {
                // Buscar imagen original como respaldo
                const originalFile = await bucket.find({ 
                    _id: new this.#mongoose.Types.ObjectId(image_id) 
                }).toArray();
                
                if (!originalFile || originalFile.length === 0) {
                    throw new this.#HttpError('Imagen no encontrada', 404, 'IMAGE_NOT_FOUND');
                }
                
                // Usar la imagen original como respaldo
                thumbnailFiles = originalFile;
            }
            
            // Configurar encabezados de respuesta para miniatura
            res.set({
                'Content-Type': thumbnailFiles[0].contentType,
                'Content-Disposition': `inline; filename="${thumbnailFiles[0].filename}"`,
                'Cache-Control': 'public, max-age=86400', // Caché por 24 horas
                'ETag': `"${thumbnailFiles[0]._id.toString()}"`,
                'X-Cache': 'MISS'
            });
            
            // Enviar archivo como stream
            const downloadStream = bucket.openDownloadStream(thumbnailFiles[0]._id);
            
            // Almacenar en caché para futuras solicitudes
            this.#cache.set(cacheKey, {
                downloadStream: bucket.openDownloadStream(thumbnailFiles[0]._id),
                contentType: thumbnailFiles[0].contentType,
                filename: thumbnailFiles[0].filename,
                etag: thumbnailFiles[0]._id.toString(),
                timestamp: Date.now()
            });
            
            downloadStream.pipe(res);
        } catch (error) {
            // Si es un error HTTP personalizado, lo enviamos directamente
            if (error.name === 'HttpError') {
                res.status(error.statusCode).json({
                    success: false,
                    message: error.message,
                    code: error.errorCode
                });
            } else {
                // Error genérico
                res.status(500).json({
                    success: false,
                    message: 'Error al obtener la miniatura',
                    error: error.message
                });
            }
        }
    }

    /**
     * Obtiene metadatos de una imagen sin descargar el contenido
     * @param {Object} options - Opciones para obtener metadatos
     * @param {string} options.image_id - ID de la imagen
     * @returns {Promise<Object>} - Metadatos de la imagen
     */
    async GetImageMetadata({ image_id }) {
        try {
            if (!image_id || !this.#mongoose.Types.ObjectId.isValid(image_id)) {
                throw new this.#HttpError('ID de imagen inválido', 400, 'INVALID_IMAGE_ID');
            }
            
            const { FSBucket } = require('../../../database/FSBucket');
            const bucket = FSBucket();
            
            // Buscar archivo en GridFS
            const file = await bucket.find({ 
                _id: new this.#mongoose.Types.ObjectId(image_id) 
            }).toArray();
            
            if (!file || file.length === 0) {
                throw new this.#HttpError('Imagen no encontrada', 404, 'IMAGE_NOT_FOUND');
            }
            
            // Extraer y devolver metadatos relevantes
            return {
                id: file[0]._id.toString(),
                filename: file[0].filename,
                contentType: file[0].contentType,
                size: file[0].length,
                uploadDate: file[0].uploadDate,
                metadata: file[0].metadata || {},
                hasThumbnail: file[0].metadata?.isThumb === true || 
                             file[0].metadata?.thumbnail === true
            };
        } catch (error) {
            throw error;
        }
    }
}
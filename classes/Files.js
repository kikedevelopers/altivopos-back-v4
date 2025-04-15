module.exports = class Files {
    constructor() {
        const { FSBucket } = require('../database/FSBucket');
        this.bucket = FSBucket();
        
        // Cache para reducir lecturas repetidas
        this.fileCache = new Map();
    }

    #HttpError = require('./HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #ObjectId = require('mongoose').Types.ObjectId;
    #sharp = require('sharp'); // Para procesamiento de imágenes
    #dayjs = require('dayjs');

    /**
     * Guardar un archivo en GridFS con optimizaciones
     * @param {Object} options - Opciones de guardado
     * @returns {Promise<Object>} - Archivo guardado
     */
    async save({ filename, buffer, mime, metadata }) {
        try {
            if (!this.bucket) throw new this.#HttpError({ message: "No se pudo identificar el bucket de GridFS." }, 400, 'INVALID_BUCKET');

            // Aplicar optimizaciones según tipo MIME
            let optimizedBuffer = buffer;
            let thumbnailBuffer = null;
            
            // Procesar imágenes para optimización y miniaturas
            if (mime.startsWith('image/') && this.#sharp) {
                try {
                    // Determinar formato según MIME type
                    const format = this.#getImageFormat(mime);
                    
                    // Crear miniatura de manera eficiente
                    if (metadata?.thumbnail) {
                        thumbnailBuffer = await this.#sharp(buffer)
                            .resize(100, 100, { fit: 'cover' })
                            .toFormat(format, { quality: 80 })
                            .toBuffer();
                    }
                    
                    // Optimizar imagen original si es necesario
                    if (buffer.length > 500000) { // Solo optimizar imágenes grandes
                        optimizedBuffer = await this.#sharp(buffer)
                            .toFormat(format, { 
                                quality: 85,
                                progressive: true
                            })
                            .toBuffer();
                    }
                } catch (err) {
                    console.error('Error optimizando imagen:', err);
                    // Continuamos con el buffer original si hay error
                }
            }

            // Guardar archivo original
            const uploadResult = await this.#uploadToGridFS(filename, optimizedBuffer, mime, metadata);
            
            // Si se generó thumbnail, guardarlo con referencia al original
            if (thumbnailBuffer) {
                const thumbnailFilename = `thumb_${filename}`;
                const thumbnailMetadata = {
                    ...metadata,
                    isThumb: true,
                    originalFileId: uploadResult._id
                };
                
                try {
                    await this.#uploadToGridFS(
                        thumbnailFilename, 
                        thumbnailBuffer, 
                        mime, 
                        thumbnailMetadata
                    );
                    
                    // No esperamos a que termine para no retrasar la respuesta principal
                } catch (thumbErr) {
                    console.error('Error guardando thumbnail:', thumbErr);
                    // Continuamos incluso si falla el thumbnail
                }
            }
            
            return uploadResult;
            
        } catch (error) {
            throw error;
        }
    }
    
    /**
     * Subir archivo a GridFS usando promisificación optimizada
     * @private
     */
    #uploadToGridFS(filename, buffer, mime, metadata) {
        return new Promise((resolve, reject) => {
            const uploadStream = this.bucket.openUploadStream(filename, {
                mime,
                metadata: {
                    mimetype: mime,
                    ...(metadata || {}),
                    uploadDate: this.#dayjs().toISOString()
                },
            });

            // Usar eventos una vez para prevenir memory leaks
            uploadStream.once('finish', () => {
                resolve(uploadStream?.gridFSFile);
            });

            uploadStream.once('error', (err) => {
                reject(err);
            });
            
            // Escribir buffer y finalizar stream
            uploadStream.end(buffer);
        });
    }
    
    /**
     * Determinar formato de imagen basado en MIME type
     * @private
     */
    #getImageFormat(mime) {
        switch(mime) {
            case 'image/jpeg': return 'jpeg';
            case 'image/png': return 'png';
            case 'image/webp': return 'webp';
            case 'image/gif': return 'gif';
            default: return 'jpeg'; // Default seguro
        }
    }

    /**
     * Guardar múltiples archivos en paralelo
     * @param {Array} files - Archivos a guardar
     * @returns {Promise<Array>} - Resultados de guardado
     */
    async saveMany(files) {
        try {
            if (!Array.isArray(files)) throw new this.#HttpError({ message: "Los archivos no son válidos." }, 400, 'INVALID_FILES');
            
            // Procesar en batches para no saturar el servidor
            const MAX_BATCH_SIZE = 3; // Procesar en grupos pequeños
            const results = [];
            
            for (let i = 0; i < files.length; i += MAX_BATCH_SIZE) {
                const batch = files.slice(i, i + MAX_BATCH_SIZE);
                const batchPromises = batch.map(file => 
                    this.save(file)
                        .then(result => ({status: 'fulfilled', value: result}))
                        .catch(error => ({status: 'rejected', reason: error}))
                );
                
                const batchResults = await Promise.all(batchPromises);
                results.push(...batchResults);
            }
            
            return results;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Eliminar un archivo por ID
     * @param {string} file_id - ID del archivo a eliminar
     * @returns {Promise<boolean>} - Resultado de eliminación
     */
    async delete(file_id) {
        try {
            if (!this.bucket) throw new this.#HttpError({ message: "No se pudo identificar el bucket de GridFS." }, 400, 'INVALID_BUCKET');
            if (!this.#isValidObjectId(file_id)) throw new this.#HttpError({ message: "El identificador del archivo no es válido." }, 400, 'INVALID_FILE_ID');

            // Buscar si tiene thumbnail asociado
            try {
                const files = await this.bucket.find({ "metadata.originalFileId": new this.#ObjectId(file_id) }).toArray();
                
                // Eliminar thumbnails si existen
                for (const thumbFile of files) {
                    await new Promise((resolve, reject) => {
                        this.bucket.delete(thumbFile._id, (err) => {
                            err ? reject(err) : resolve(true);
                        });
                    });
                }
            } catch (thumbErr) {
                console.error("Error al buscar thumbnails:", thumbErr);
                // Continuar incluso si falla la búsqueda de thumbnails
            }

            // Eliminar archivo principal
            return new Promise((resolve, reject) => {
                this.bucket.delete(new this.#ObjectId(file_id), (err) => {
                    if (err) {
                        console.error("Error al eliminar el archivo:", err);
                        reject(err);
                    } else {
                        // Limpiar caché si existe
                        this.fileCache.delete(file_id.toString());
                        resolve(true);
                    }
                });
            });
        } catch (error) {
            throw error;
        }
    }

    /**
     * Eliminar múltiples archivos en paralelo
     * @param {Array} file_ids - IDs de archivos a eliminar
     * @returns {Promise<Array>} - Resultados de eliminación
     */
    async deleteMany(file_ids) {
        try {
            if (!Array.isArray(file_ids)) throw new this.#HttpError({ message: "Los IDs de archivos no son válidos." }, 400, 'INVALID_FILE_IDS');
            
            // Procesar eliminaciones en paralelo
            const deletePromises = file_ids.map(id => 
                this.delete(id)
                    .then(() => ({status: 'fulfilled', id}))
                    .catch(error => ({status: 'rejected', id, error}))
            );
            
            return await Promise.all(deletePromises);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Buscar archivos por IDs con opciones mejoradas
     * @param {Array} file_ids - IDs de archivos
     * @param {Object} config - Opciones de búsqueda
     * @returns {Promise<Array>} - Archivos encontrados
     */
    async find(file_ids, config) {
        try {
            const { 
                include_buffer = false, 
                include_base64 = false,
                include_thumbnail = true
            } = (config || {});

            if (!Array.isArray(file_ids) || file_ids.length <= 0) {
                throw new this.#HttpError({ message: "No se pudieron identificar los archivos." }, 400, 'INVALID_FILES');
            }
            
            // Convertir a string para normalizar
            const normalizedIds = file_ids.map(id => id.toString());
            
            // Buscar en caché si no se requiere buffer específico
            if (!include_buffer && !include_base64) {
                const cachedResults = normalizedIds
                    .filter(id => this.fileCache.has(id))
                    .map(id => ({
                        status: 'fulfilled',
                        value: this.fileCache.get(id)
                    }));
                
                if (cachedResults.length === normalizedIds.length) {
                    return cachedResults;
                }
            }
            
            // Filtrar IDs no en caché
            const idsToFetch = normalizedIds.filter(id => 
                !this.fileCache.has(id) || include_buffer || include_base64
            );
            
            if (idsToFetch.length === 0) {
                return normalizedIds.map(id => ({
                    status: 'fulfilled',
                    value: this.fileCache.get(id)
                }));
            }
            
            // Obtener en paralelo con batch de 10
            const results = [];
            const BATCH_SIZE = 10;
            
            for (let i = 0; i < idsToFetch.length; i += BATCH_SIZE) {
                const batch = idsToFetch.slice(i, i + BATCH_SIZE);
                const batchPromises = batch.map(async (id) => {
                    try {
                        const file_oid = new this.#ObjectId(id);
                        const file_data = await this.bucket.find({ _id: file_oid }).toArray();
                        
                        if (!file_data || file_data.length === 0) {
                            throw new Error(`Archivo no encontrado: ${id}`);
                        }
                        
                        const mimetype = file_data[0].metadata?.mimetype || 'application/octet-stream';
                        const result = {
                            _id: id,
                            filename: file_data[0].filename,
                            mimetype,
                            url: `/api/files/${id}`,
                            metadata: file_data[0].metadata || {}
                        };
                        
                        // Obtener buffer si se solicita
                        if (include_buffer) {
                            result.buffer = await this.#getImageBuffer(file_oid);
                        }
                        
                        // Obtener base64 si se solicita
                        if (include_base64) {
                            const buffer_base = await this.#getImageBuffer(file_oid);
                            result.base64 = `data:${mimetype};base64,${buffer_base.toString('base64')}`;
                        }
                        
                        // Añadir URL de thumbnail si existe y se solicita
                        if (include_thumbnail) {
                            result.thumbnail = `/api/files/${id}/thumbnail`;
                        }
                        
                        // Guardar en caché para futuras consultas
                        this.fileCache.set(id, result);
                        
                        return { status: 'fulfilled', value: result };
                    } catch (error) {
                        return { status: 'rejected', reason: error };
                    }
                });
                
                const batchResults = await Promise.all(batchPromises);
                results.push(...batchResults);
            }
            
            // Combinar resultados de caché con nuevos resultados
            const finalResults = [...results];
            
            for (const id of normalizedIds) {
                if (!idsToFetch.includes(id)) {
                    finalResults.push({
                        status: 'fulfilled',
                        value: this.fileCache.get(id)
                    });
                }
            }
            
            return finalResults;
            
        } catch (error) {
            throw error;
        }
    }

    /**
     * Obtener buffer de imagen por ID
     * @private
     */
    async #getImageBuffer(file_id) {
        return new Promise((resolve, reject) => {
            const downloadStream = this.bucket.openDownloadStream(file_id);
            const chunks = [];
            
            downloadStream.on('data', (chunk) => chunks.push(chunk));
            downloadStream.on('end', () => resolve(Buffer.concat(chunks)));
            downloadStream.on('error', (err) => reject(err));
        });
    }

    /**
     * Crear modelo de archivo a partir de datos recibidos
     * @static
     */
    static async createFileModel(file) {
        try {
            const file_model = await Files.validate(file);
            const { base64 = "", filename = "", file_mime = "" } = (file_model || {});

            const buffer = await Files.createBuffer(base64);
            const mime = await Files.getMimeType(file_mime, buffer);
            const ext = await Files.getExt(filename, buffer);
            const name = `${Files.randomFileName()}.${ext}`;

            return { buffer, mime, filename: name };
        } catch (error) {
            throw error;
        }
    }

    /**
     * Crear buffer a partir de string base64
     * @static
     */
    static createBuffer(file_base64) {
        try {
            const HttpError = require('./HttpError');
            if (!file_base64) throw new HttpError({ message: "El archivo no es válido." }, 400, 'INVALID_FILE');
            return Buffer.from(file_base64, "base64");
        } catch (error) {
            throw error;
        }
    }

    /**
     * Obtener tipo MIME de archivo
     * @static
     */
    static async getMimeType(file_mime, buffer) {
        try {
            let mime = null;
            const HttpError = require('./HttpError');
            const { fromBuffer } = require('file-type');

            if (Files.mimeTypes.includes(file_mime)) {
                mime = file_mime;
            } else {
                if (!Buffer.isBuffer(buffer)) throw new HttpError({ message: "El buffer del archivo no es válido." }, 400, 'INVALID_FILE');
                const fileType = await fromBuffer(buffer);
                mime = fileType?.mime || null;
            }

            if (!mime) throw new HttpError({ message: "No se pudo identificar el tipo de archivo." }, 400, 'INVALID_MIME_TYPE');

            return mime;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Obtener extensión de archivo
     * @static
     */
    static async getExt(filename, buffer) {
        try {
            let ext = null;
            const HttpError = require('./HttpError');
            const { fromBuffer } = require('file-type');

            if (filename) {
                ext = filename.split('.').pop();
            } else {
                if (!Buffer.isBuffer(buffer)) throw new HttpError({ message: "El buffer del archivo no es válido." }, 400, 'INVALID_FILE');
                const fileType = await fromBuffer(buffer);
                ext = fileType?.ext || null;
            }

            if (!ext) throw new HttpError({ message: "No se pudo identificar la extensión del archivo." }, 400, 'INVALID_EXTENSION');

            return ext;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Generar nombre aleatorio para archivo
     * @static
     */
    static randomFileName() {
        const dayjs = require('dayjs');
        const name = `${dayjs().format('DDMMYYYYHHmmss')}-${dayjs().unix()}`;
        return name;
    }

    /**
     * Esquema de validación para archivos
     * @static
     */
    static schema() {
        const { z } = require('zod');

        return z.object({
            base64: z.string({ message: "El archivo no tiene un formato válido." }).trim().base64({ message: "El archivo no tiene un formato válido." }),
            filename: z.string({ message: "El nombre del archivo es requerido." }).trim(),
            file_mime: z.string({ message: "El tipo de archivo es requerido." }).trim().refine((value) => Files.mimeTypes.includes(value), { message: "El tipo de archivo no es válido." }),
        });
    }

    /**
     * Validar archivo según esquema
     * @static
     */
    static async validate(payload) {
        try {
            const HttpError = require('./HttpError');
            const result = await Files.schema().safeParse(payload);
            const { success, error, data } = result;
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR');
            return data;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Tipos MIME permitidos
     * @static
     */
    static mimeTypes = [
        "image/jpeg",       // JPEG images
        "image/png",        // PNG images
        "image/gif",        // GIF images
        "image/bmp",        // BMP images
        "image/webp",       // WEBP images
        "image/svg+xml",    // SVG vector images
        "image/tiff",       // TIFF images
        "image/x-icon",     // ICO icon files
        "image/vnd.microsoft.icon", // ICO icon files (alternativo)
        "image/heic",       // HEIC images (High Efficiency Image Format)
        "image/heif",       // HEIF images (High Efficiency Image Format)
        "image/avif",       // AVIF images (AV1 Image File Format)
        "image/jp2",        // JPEG 2000 images
        "image/jpx",        // JPEG 2000 images (extended)
        "image/jpm",        // JPEG 2000 images (multilayer)
        "image/x-canon-cr2", // Canon CR2 raw images
        "image/x-nikon-nef", // Nikon NEF raw images
        "image/x-adobe-dng", // Adobe DNG raw images
        "image/x-fuji-raf",  // Fuji RAF raw images
        "image/x-sony-arw",  // Sony ARW raw images
        "image/x-panasonic-rw2", // Panasonic RW2 raw images
        "image/x-olympus-orf", // Olympus ORF raw images
        "image/x-pentax-pef",  // Pentax PEF raw images
        "image/x-sigma-x3f",   // Sigma X3F raw images
        "image/x-portable-anymap", // PAM images
        "image/x-portable-bitmap", // PBM images
        "image/x-portable-graymap", // PGM images
        "image/x-portable-pixmap", // PPM images
    ]
}

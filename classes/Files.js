module.exports = class Files {
    constructor() {
        const { FSBucket } = require('../database/FSBucket');
        this.bucket = FSBucket()
    }

    #HttpError = require('./HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId
    #ObjectId = require('mongoose').Types.ObjectId

    save({ filename, buffer, mime, metadata }) {
        try {
            if (Boolean(this.bucket) === false) throw new HttpError({ message: "No se pudo identificar el bucket de GridFS." }, 400, 'INVALID_BUCKET')

            const uploadStream = this.bucket.openUploadStream(filename, {
                mime,
                metadata: {
                    mimetype: mime,
                    ...(metadata || {})
                },
            })

            uploadStream.end(buffer)

            return new Promise((resolve, reject) => {
                uploadStream.on('finish', () => {
                    resolve(uploadStream?.gridFSFile)
                })

                uploadStream.on('error', async (err) => {
                    reject(err)
                })
            })

        } catch (error) {
            throw error
        }
    }

    saveMany(files) {
        try {
            if (Array.isArray(files) === false) throw new this.#HttpError({ message: "El archivo no es valido." }, 400, 'INVALID_FILE')

            files = files.map((file) => this.save(file))

            return Promise.allSettled(files)
        } catch (error) {
            throw error
        }
    }



    delete(file_id) {
        try {
            if (Boolean(this.bucket) === false) throw new this.#HttpError({ message: "No se pudo identificar el bucket de GridFS." }, 400, 'INVALID_BUCKET');
            if (this.#isValidObjectId(file_id) === false) throw new this.#HttpError({ message: "El identificador del archivo no es valido." }, 400, 'INVALID_FILE_ID')

            return new Promise((resolve, reject) => {
                this.bucket.delete(file_id, (err) => {
                    if (err) {
                        console.error("Error al eliminar el archivo:", err);
                        reject(err);
                    } else {
                        resolve(true);
                    }
                });
            });
        } catch (error) {
            throw error
        }
    }

    deleteMany(file_ids) {
        try {
            if (Array.isArray(file_ids) === false) throw new this.#HttpError({ message: "El archivo no es valido." }, 400, 'INVALID_FILE')
            const delete_files = file_ids.map((id) => this.delete(id))
            return Promise.allSettled(delete_files)
        } catch (error) {
            throw error
        }
    }

    async find(file_ids, config){
        try {
            const { include_buffer=false, include_base64=false } = (config || {})

            if ( (Array.isArray(file_ids) === false) || file_ids.length <= 0 ) throw new this.#HttpError({ message: "No se pudo identificar el archivo." }, 400, 'INVALID_FILE')
            return await Promise.allSettled(
                file_ids.map(async (id) => {
                    const file_oid = new this.#ObjectId(id)
                    const file_data = await this.bucket.find({ _id: file_oid }).toArray();

                    const mimetype = file_data[0].metadata?.mimetype || 'application/octet-stream'

                    const buffer = include_buffer === true ? await this.#getImageBuffer(file_oid) : null
                    let base64 = null
                    if( include_base64 === true ) {
                        const buffer_base = await this.#getImageBuffer(file_oid)
                        base64 = `data:${mimetype};base64,${buffer_base.toString('base64')}`
                    }

                    return {
                        ...(include_buffer === true ? { buffer } : {}),
                        ...(include_base64 === true ? { base64 } : {}),
                        filename: file_data[0].filename,
                        mimetype,
                    }
                })
            )
        } catch (error) {
            throw error
        }
    }

    async #getImageBuffer(file_id) {
        return new Promise((resolve, reject) => {
            const downloadStream = this.bucket.openDownloadStream(file_id);
            const chunks = [];
            downloadStream.on('data', (chunk) => chunks.push(chunk));
            downloadStream.on('end', () => resolve(Buffer.concat(chunks)));
            downloadStream.on('error', (err) => reject(err));
        });
    }

    static async createFileModel(file) {
        try {
            const file_model = await Files.validate(file)
            const { base64 = "", filename = "", file_mime = "" } = (file_model || {})

            const buffer = await Files.createBuffer(base64)
            const mime = await Files.getMimeType(file_mime, buffer)
            const ext = await Files.getExt(filename, buffer)
            const name = `${Files.randomFileName()}.${ext}`

            return { buffer, mime, filename: name }
        } catch (error) {
            throw error
        }
    }

    static createBuffer(file_base64) {
        try {
            const HttpError = require('./HttpError');
            if (Boolean(file_base64) === false) throw new HttpError({ message: "El archivo no es valido." }, 400, 'INVALID_FILE')
            return Buffer.from(file_base64, "base64")
        } catch (error) {
            throw error
        }
    }

    static async getMimeType(file_mime, buffer) {
        try {
            let mime = null
            const HttpError = require('./HttpError');
            const { fromBuffer } = require('file-type');

            if (Files.mimeTypes.includes(file_mime) === true) {
                mime = file_mime
            } else {
                if (Buffer.isBuffer(buffer) === false) throw new HttpError({ message: "El buffer del archivo no es valido." }, 400, 'INVALID_FILE')
                const fileType = await fromBuffer(buffer)
                mime = fileType?.mime || null
            }

            if (Boolean(mime) === false) throw new HttpError({ message: "No se pudo identificar el tipo de archivo." }, 400, 'INVALID_MIME_TYPE')

            return mime
        } catch (error) {
            throw error
        }
    }

    static async getExt(filename, buffer) {
        try {
            let ext = null
            const HttpError = require('./HttpError');
            const { fromBuffer } = require('file-type');

            if (Boolean(filename) === true) {
                ext = filename.split('.').pop()
            } else {
                if (Buffer.isBuffer(buffer) === false) throw new HttpError({ message: "El buffer del archivo no es valido." }, 400, 'INVALID_FILE')
                const fileType = await fromBuffer(buffer)
                ext = fileType?.ext || null
            }

            if (Boolean(ext) === false) throw new HttpError({ message: "No se pudo identificar la extension del archivo." }, 400, 'INVALID_EXTENSION')

            return ext
        } catch (error) {
            throw error
        }
    }

    static randomFileName() {
        const dayjs = require('dayjs')
        const name = `${dayjs().format('DDMMYYYYHHmmss')}-${dayjs().unix()}`
        return name
    }

    static schema() {
        const { z } = require('zod')

        let schema = z.object({
            base64: z.string({ message: "El archivo no tiene un formato valido." }).trim().base64({ message: "El archivo no tiene un formato valido." }),
            filename: z.string({ message: "El nombre del archivo es requerido." }).trim(),
            file_mime: z.string({ message: "El tipo de archivo es requerido." }).trim().refine((value) => Files.mimeTypes.includes(value), { message: "El tipo de archivo no es valido." }),
        })

        return schema
    }

    static async validate(payload) {
        try {
            const HttpError = require('./HttpError')
            const result = await Files.schema().safeParse(payload)
            const { success, error, data } = result
            if (success === false) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }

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

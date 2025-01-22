const { default: mongoose } = require('mongoose');

module.exports = {
    GetMimeTypeFromBuffer: async (buffer) => {
        try {
            const { fromBuffer } = require('file-type');
            const HttpError = require('../classes/HttpError');
    
            if( Buffer.isBuffer(buffer) === false ) throw new HttpError({ message: "El buffer no es valido." }, 400, 'INVALID_BUFFER')
    
            const fileType = await fromBuffer(buffer)
            const mime = fileType?.mime || null
            
            if( Boolean(mime) === false ) throw new HttpError({ message: "No se pudo identificar el tipo de archivo." }, 400, 'INVALID_MIME_TYPE')

            return mime;
        } catch (error) {
            throw error
        }
    },
    GetExtensionFromBuffer: async (buffer) => {
        try {
            const { fromBuffer } = require('file-type');
            const HttpError = require('../classes/HttpError');
    
            if( Buffer.isBuffer(buffer) === false ) throw new HttpError({ message: "El buffer no es valido." }, 400, 'INVALID_BUFFER')
    
            const fileType = await fromBuffer(buffer)
            const ext = fileType?.ext || null
            
            if( Boolean(ext) === false ) throw new HttpError({ message: "No se pudo identificar la extension del archivo." }, 400, 'INVALID_EXTENSION')

            return ext;
        } catch (error) {
            throw error
        }
    },
    RandomFileName: () => {
        const dayjs = require('dayjs')
        const name = `${dayjs().format('DDMMYYYYHHmmss')}-${dayjs().unix()}`
        return name
    },
    UploadFileToGridFS: (file_data, config={}) => {
        try {
            const { session } = (config || {})
            const { FSBucket } = require('../database/FSBucket');
            const bucket = FSBucket()
            if(Boolean(bucket) === false) throw new HttpError({ message: "No se pudo identificar el bucket de GridFS." }, 400, 'INVALID_BUCKET')
            
            const { contentType=null, filename=null, data=null, company_id, user, metadata={} } = (file_data || {})

            if( Boolean(contentType) === false ) throw new HttpError({ message: "El tipo de archivo no es valido." }, 400, 'INVALID_CONTENT_TYPE')
            if( Boolean(filename) === false ) throw new HttpError({ message: "El nombre del archivo no es valido." }, 400, 'INVALID_FILENAME')
            if( Boolean(data) === false ) throw new HttpError({ message: "El archivo no es valido." }, 400, 'INVALID_DATA')
            if( mongoose.isValidObjectId(company_id) === false ) throw new HttpError({ message: "El identificador del negocio no es valido." }, 400, 'INVALID_ID')

            const uploadStream = bucket.openUploadStream(filename, {
                contentType,
                metadata: {
                    company: company_id,
                    ...( (Boolean(user?._id) === true) ? {
                        registeredBy: {
                            _id: user?._id,
                            name: user?.full_name,
                        },
                    } : {} ),
                    ...metadata,
                },
                ...((Boolean(session) === true) ? { session } : {})
            })
            uploadStream.end(data)

            return new Promise((resolve, reject) => {
                uploadStream.on('finish', () => {
                    console.log("El archivo se ha subido correctamente.")
                    resolve(uploadStream?.gridFSFile)
                })

                uploadStream.on('error', async (err) => {
                    console.log("Error al subir el archivo.")
                    if( session ) {
                        await session.abortTransaction();
                        await session.endSession();
                    }
                    reject(err)
                })
            })

        } catch (error) {
            throw error
        }
    }
}
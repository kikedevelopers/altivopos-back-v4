module.exports = class SaveProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.getEnv = require('../../../utils/getEnv');
    }

    async insertImages({ files, company_id, product_id }){
        let results = []
        if( Array.isArray(files) && files.length >= 1 ){

            if( !this.isValidObjectId(product_id) ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')
            if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const buffers = files.map(file => Buffer.from(file, "base64"))
            const { GetExtensionFromBuffer, GetMimeTypeFromBuffer, RandomFileName, UploadFileToGridFS } = require('../../../utils/Files')
            for( let index in buffers ){
                index = Number(index)
                const buffer = buffers[index]
                const mime = await GetMimeTypeFromBuffer(buffer)
                const ext = await GetExtensionFromBuffer(buffer)
                const filename = `${RandomFileName()}${index}.${ext}`

                const file_data = {
                    contentType: mime,
                    filename,
                    data: buffer,
                    company_id,
                    metadata: { product_id }
                }
                const file = await UploadFileToGridFS(file_data)
                results.push(file)
            }
        }
        return results
    }

    async exec(payload={}){
        const  session = await require('mongoose').startSession()
        await session.startTransaction();

        try {
            const { name, description, stock, min_stock, skucode, barcode, cost, prices, consecutive, recipes, isCompound, files, company_id, category } = (payload || {})

            // Registra producto
            const result = await this.model_product.create([{
                name, consecutive, description, stock, min_stock, skucode, barcode, cost, prices, recipes, category, isCompound, company: company_id
            }], { session })
            let product = (result || [])[0]

            if( this.isValidObjectId(product?._id) === false ) throw new this.HttpError('Error al registrar el producto.', 404, 'UNFINISHED_OPERATION')

            // Registra imágenes del producto
            const bucket_files = await this.insertImages({ company_id, files, product_id: product?._id, session  })
            if( bucket_files.length === (files || []).length ){
                const product_images_url = bucket_files.map((file) => `${this.getEnv("HOST")}/image/${file._id}`)
                // Actualiza producto con las imágenes almacenadas
                product = await this.model_product.findOneAndUpdate({ _id: product?._id },
                    { $set: { images: product_images_url } },
                    { session, new: true }
                )
                .select({ updatedAt: 0, company: 0 })
                .lean()
            }

            await session.commitTransaction();
            return product
        } catch (error) {
            await session.abortTransaction()
            throw error
        } finally {
            await session.endSession()
        }
    }
}
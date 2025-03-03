module.exports = class SaveProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.getEnv = require('../../../utils/getEnv');
    }

    async insertImages({ files, company_id, product_id }){
        let results = null
        if( Array.isArray(files) && files.length >= 1 ){
            const Files = require('../../../classes/Files')
            let file_models = await Promise.allSettled(files.map((file) => Files.createFileModel(file) ))
            
            if( file_models.every((file) => file.status === 'fulfilled') ){
                file_models = file_models.map((file, index) => ({
                    ...file.value,
                    filename: `${(index+1)}${file.value.filename}`,
                    metadata: {
                        file_real_name: files[index].filename,
                        company: company_id,
                        product: product_id
                    }
                }))
                
                const bucket_fs = new Files()
                const bucket_files = await bucket_fs.saveMany(file_models)
                
                if( bucket_files.every((file) => file.status === 'fulfilled') ){
                    results = {
                        success: true,
                        data: bucket_files.map((file) => file.value)
                    }
                }else{
                    results = {
                        success: false,
                        data: bucket_files.filter((fl) => (fl.status === "fulfilled")).map((fl) => fl.value._id)
                    }
                }
            }
        }
        return results
    }

    async exec(payload={}){
        const  session = await require('mongoose').startSession()
        await session.startTransaction();
        let file_ids = []
        try {
            const { name, description, stock, min_stock, skucode, barcode, cost, prices, consecutive, recipes, isCompound, files, company_id, category } = (payload || {})

            // Registra producto
            const result = await this.model_product.create([{
                name, consecutive, description, stock, min_stock, skucode, barcode, cost, prices, recipes, category, isCompound, company: company_id
            }], { session })
            let product = (result || [])[0]

            if( this.isValidObjectId(product?._id) === false ) throw new this.HttpError('Error al registrar el producto.', 404, 'UNFINISHED_OPERATION')

            // Registra imágenes del producto
            if( Array.isArray(files) && files.length >= 1 ){
                const f_system = await this.insertImages({ company_id, files, product_id: product?._id })
                const { success, data } = (f_system || {})
    
                if( (success === true) ){
                    file_ids = data.map((file) => (file?._id))
                    await this.model_product.updateOne({ _id: (product?._id) }, { $set: { images: file_ids } }, { session })
                }else{
                    file_ids = data
                    throw new this.HttpError('Error al registrar las imágenes del producto.', 404, 'UNFINISHED_OPERATION')
                }
            }

            await session.commitTransaction();
            return product
        } catch (error) {
            await session.abortTransaction() // Abortar la transacción de la session

            /** Eliminar archivos subidos */
            const Files = require('../../../classes/Files')
            const fs = new Files()
            await fs.deleteMany(file_ids)
            /** Eliminar archivos subidos */

            throw error
        } finally {
            await session.endSession()
        }
    }
}
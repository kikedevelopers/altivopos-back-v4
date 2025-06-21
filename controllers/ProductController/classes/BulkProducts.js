const { FSBucket } = require('../../../database/FSBucket')
const Redis = require('../../../classes/Redis')

module.exports = class BulkProducts {
    constructor(){
        this.xlsx = require('xlsx')
        this.HttpError = require('../../../classes/HttpError')
        this.model_product = require('../../../database/models/Product')
        this.valid_fields = {
            "nombre": "name",
            "descripcion": "description",
            "empaque": "packaging",
            "stock": "stock",
            "stock_minimo": "min_stock",
            "codigo_sku": "skucode",
            "codigo_de_barra": "barcode",
            "costo": "cost",
            "precio_de_venta_1": "sale_price_1",
            "precio_de_venta_2": "sale_price_2",
            "precio_de_venta_3": "sale_price_3",
            "consecutivo": "consecutive"
        } // Campos validos para la carga masiva
    }

    validateItems(collection){
        const { z } = require('zod')
        const ValidateProduct = require('./ValidateProduct')
        const validateProduct = new ValidateProduct()
        const schema = validateProduct.schema({
            pick: { name: true, description: true, packaging: true, stock: true, min_stock: true, skucode: true, barcode: true, cost: true, prices: true }
        })
        const array_schema = z.array(schema).min(1, { message: "Añade al menos un item a la lista para continuar." })
        const { success, data, error } = array_schema.safeParse(collection)
        if( success === false ) throw new this.HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
        return data
    }

    validate(payload){
        const { z } = require('zod')
        const schema = z.string().base64().min(1, { message: "El archivo es requerido." })
        const { success, error, data } = schema.safeParse(payload)
        if( success === false ) throw new this.HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
        return data
    }

    getData(data){
        const file_buffer = Buffer.from(data, "base64");
        const workbook = this.xlsx.read(file_buffer, { type: "buffer" });
        const sheet_name = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheet_name]
        const json_data = this.xlsx.utils.sheet_to_json(sheet);
        return json_data
    }

    normalizePrices(item_object){
        const { sale_price_1, sale_price_2, sale_price_3 } = (item_object || {})
        const prices = []
        
        if( Boolean(sale_price_1) ) prices.push({ sale_price: sale_price_1, profit: 0, percentage: 0 })
        if( Boolean(sale_price_2) ) prices.push({ sale_price: sale_price_2, profit: 0, percentage: 0 })
        if( Boolean(sale_price_3) ) prices.push({ sale_price: sale_price_3, profit: 0, percentage: 0 })

        return prices
    }

    clearFields(collection){
        let new_collection = []
        if( Array.isArray(collection) && collection.length >= 1 ){
            for(let item of collection){
                let keys = Object.keys(item)
                let new_object = {}
                
                for( let key of keys ){
                    const normalize_key = String(key)
                        .normalize("NFD") // Descompone caracteres con acentos en su forma base
                        .replace(/[\u0300-\u036f]/g, "") // Elimina los diacríticos (acentos, tildes, etc.)
                        .replace(/[^a-zA-Z0-9\s]/g, "") // Elimina caracteres especiales, dejando solo letras, números y espacios
                        .trim() // Elimina espacios en blanco al inicio y final
                        .replace(/\s+/g, "_") // Reemplaza los espacios por "_"
                        .toLowerCase() // Convierte todo a minúsculas

                    const new_key = this.valid_fields[normalize_key]
                    new_object[new_key] = item[key]
                    if( ["cost", "stock", "min_stock", "barcode"].includes(new_key) && Boolean(new_object[new_key]) === true ) new_object[new_key] = String(new_object[new_key])
                }
                new_object.prices = this.normalizePrices(new_object)
                new_object.prices = JSON.stringify(new_object.prices)
                new_collection.push(new_object)
            }
        }
        return new_collection
    }

    async storeFileInRegistry({buffer, company_id, user}){
        try {
            const { GetExtensionFromBuffer, GetMimeTypeFromBuffer, RandomFileName, UploadFileToGridFS } = require('../../../utils/Files')
            const mime = await GetMimeTypeFromBuffer(buffer)
            const ext = await GetExtensionFromBuffer(buffer)
            const filename = `${RandomFileName()}.${ext}`
            const file_data = { contentType: mime, filename, data: buffer, company_id, user }
            const file = await UploadFileToGridFS(file_data)
            return file
        } catch (error) {
            throw error
        }
    }

    async bulkOps(collection, company_id){
        try {
            let bulkOps = []
            if( Array.isArray(collection) && (collection.length >= 1) ){
                let insertOps = collection.filter(item => Boolean(item?.consecutive) === false)
                // let updateOps = collection.filter(item => Boolean(item?.consecutive) === true)
                const Consecutive = require("../../../classes/Consecutive")
                const consecutiveInstance = new Consecutive({ mongoose_model: require("../../../database/models/Product") })
                const initial_consecutive = await consecutiveInstance.assign(company_id)

                insertOps = insertOps.map((item, index) => {
                    const ops = {
                        insertOne: {
                            document: { ...item, consecutive: (initial_consecutive+index), company: company_id }
                        }
                    }
                    return ops
                })

                bulkOps = [...insertOps]

            }
            return bulkOps
        } catch (error) {
            throw error
        }
    }
    
    async bulkWrite(bulkOps){
        const mongoose = require('mongoose')
        const session = await mongoose.startSession()
        session.startTransaction()
        try {
            const bulkWrite = await this.model_product.bulkWrite(bulkOps, { session })
            await session.commitTransaction();
            return bulkWrite
        } catch (error) {
            await session.abortTransaction();
            throw error
        } finally {
            await session.endSession();
        }
    }

    async exec(payload){
        try {
            const { data, company_id, user } = (payload || {})
            const base64 = this.validate(data)
            const products_collection = this.getData(base64)
            const normalize_data = this.clearFields(products_collection)
            const collection = this.validateItems(normalize_data)
            const bulkOps = await this.bulkOps(collection, company_id)
            const bulkWrite = await this.bulkWrite(bulkOps)
            const buffer = Buffer.from(data, "base64");
            this.storeFileInRegistry({buffer, company_id, user})

            // Limpiar el caché de productos en Redis para asegurar que se obtengan datos actualizados
            try {
                const cacheKey = `${company_id}:pos_products`;
                await Redis.delete(cacheKey);
                console.log(`Caché eliminado: ${cacheKey} después de carga masiva de productos`);
            } catch (cacheError) {
                console.error('Error al limpiar el caché de productos:', cacheError);
                // No lanzamos el error para no interrumpir el flujo principal
            }

            console.log(bulkWrite)
        } catch (error) {
            throw error
        }
    }

}
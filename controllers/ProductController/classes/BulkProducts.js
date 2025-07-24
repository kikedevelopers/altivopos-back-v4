const { FSBucket } = require('../../../database/FSBucket')
const Redis = require('../../../classes/Redis')
const mongoose = require('mongoose')

module.exports = class BulkProducts {
    constructor() {
        this.xlsx = require('xlsx')
        this.HttpError = require('../../../classes/HttpError')
        this.model_product = require('../../../database/models/Product')
        this.isValidObjectId = mongoose.isValidObjectId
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
            "tipo": "isCompound",
            "tipo_producto": "isCompound",
            "es_compuesto": "isCompound"
        } // Campos validos para la carga masiva
    }

    validateItems(collection) {
        const { z } = require('zod')
        const ValidateProduct = require('./ValidateProduct')
        const validateProduct = new ValidateProduct()
        const schema = validateProduct.schema({
            pick: { 
                name: true, 
                description: true, 
                packaging: true, 
                stock: true, 
                min_stock: true, 
                skucode: true, 
                barcode: true, 
                cost: true, 
                prices: true,
                isCompound: true
            }
        })
        const array_schema = z.array(schema).min(1, { message: "Añade al menos un item a la lista para continuar." })
        const { success, data, error } = array_schema.safeParse(collection)
        if (success === false) throw new this.HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
        return data
    }

    validate(payload) {
        const { z } = require('zod')
        const schema = z.string().base64().min(1, { message: "El archivo es requerido." })
        const { success, error, data } = schema.safeParse(payload)
        if (success === false) throw new this.HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
        return data
    }

    getData(data) {
        const file_buffer = Buffer.from(data, "base64");
        const workbook = this.xlsx.read(file_buffer, { type: "buffer" });
        const sheet_name = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheet_name]
        const json_data = this.xlsx.utils.sheet_to_json(sheet);
        return json_data
    }

    normalizePrices(item_object, cost) {
        const prices = []
        
        // Buscar directamente usando los nombres de columna del Excel
        const price1 = item_object['precio_de_venta_1']
        const price2 = item_object['precio_de_venta_2']
        const price3 = item_object['precio_de_venta_3']
        
        console.log("🚀 ~ Precios encontrados:", { price1, price2, price3 })
        
        const baseCost = Number(cost || 0)
        
        if (price1 !== undefined && price1 !== null && price1 !== '') {
            const salePrice = Number(price1)
            const profit = salePrice - baseCost
            const percentage = baseCost > 0 ? (profit / baseCost) * 100 : 0
            prices.push({ sale_price: salePrice, profit, percentage })
        }
        if (price2 !== undefined && price2 !== null && price2 !== '') {
            const salePrice = Number(price2)
            const profit = salePrice - baseCost
            const percentage = baseCost > 0 ? (profit / baseCost) * 100 : 0
            prices.push({ sale_price: salePrice, profit, percentage })
        }
        if (price3 !== undefined && price3 !== null && price3 !== '') {
            const salePrice = Number(price3)
            const profit = salePrice - baseCost
            const percentage = baseCost > 0 ? (profit / baseCost) * 100 : 0
            prices.push({ sale_price: salePrice, profit, percentage })
        }

        return prices
    }

    clearFields(collection) {
        let new_collection = []
        if (Array.isArray(collection) && collection.length >= 1) {
            for (let item of collection) {
                console.log("🚀 ~ Excel item original:", item)
                let keys = Object.keys(item)
                let new_object = {}

                for (let key of keys) {
                    const normalize_key = String(key)
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .replace(/[^a-zA-Z0-9\s]/g, "")
                        .trim()
                        .replace(/\s+/g, "_")
                        .toLowerCase()

                    const new_key = this.valid_fields[normalize_key]
                    if (new_key) {
                        // Convertir tipo_producto a booleano
                        if (new_key === 'isCompound') {
                            const value = String(item[key]).toLowerCase()
                            new_object[new_key] = value === 'compuesto' || value === 'true' || value === '1'
                        } else {
                            new_object[new_key] = item[key]
                        }
                    }
                }

                console.log("🚀 ~ new_object antes de procesar precios:", new_object)

                // Procesar precios usando el objeto original y calcular profit/porcentaje
                const prices = this.normalizePrices(item, item['costo'] || item['cost'])
                new_object.prices = prices
                new_object.min_stock = item['stock_minimo'] || item['min_stock']
                
                // Asegurar que isCompound tenga valor
                if (new_object.isCompound === undefined) {
                    const tipoProducto = String(item['tipo_producto'] || '').toLowerCase()
                    new_object.isCompound = tipoProducto === 'compuesto' || tipoProducto === 'true' || tipoProducto === '1'
                }

                console.log("🚀 ~ precios procesados:", prices)
                console.log("🚀 ~ new_object final:", new_object)

                // Filtrar productos sin precios
                if (prices.length === 0) {
                    console.warn('Producto sin precios:', new_object.name)
                    continue // Saltar este producto
                }

                new_collection.push(new_object)
            }
        }
        console.log("🚀 ~ new_collection final:", new_collection)
        return new_collection
    }

    /**
    * Busca un empaque por nombre y devuelve su ID
    * @param {string} packagingName - Nombre del empaque a buscar
    * @param {string} company_id - ID de la compañía
    * @returns {Promise<string|null>} - ID del empaque o null si no se encuentra
    */
    async findPackagingByName(packagingName, company_id) {
        try {
            if (!packagingName || !company_id) return null;

            // Normalizar el nombre del empaque para la búsqueda
            const normalizedName = String(packagingName)
                .trim()
                .toLowerCase();

            // Buscar el empaque en la base de datos
            const PackagingModel = require('../../../database/models/Packaging');
            const packaging = await PackagingModel.findOne({
                name: { $regex: new RegExp(`^${normalizedName}$`, 'i') }, // Búsqueda case-insensitive
                company: company_id
            });

            return packaging ? packaging._id.toString() : null;
        } catch (error) {
            console.error('Error al buscar empaque por nombre:', error);
            return null;
        }
    }
    /**
    * Procesa los datos de productos para resolver referencias por nombre
    * @param {Array} collection - Colección de productos a procesar
    * @param {string} company_id - ID de la compañía
    * @returns {Promise<Array>} - Colección de productos con referencias resueltas
    */
    async resolveReferences(collection, company_id) {
        if (!Array.isArray(collection) || collection.length === 0) return collection;

        const processedCollection = [];
        const packagingCache = {}; // Cache para evitar búsquedas repetidas

        for (const item of collection) {
            const processedItem = { ...item };

            // Procesar el campo de empaque si existe
            if (processedItem.packaging && !this.isValidObjectId(processedItem.packaging)) {
                const packagingName = processedItem.packaging;

                // Verificar si ya tenemos este empaque en caché
                if (!packagingCache[packagingName]) {
                    packagingCache[packagingName] = await this.findPackagingByName(packagingName, company_id);
                }

                // Asignar el ID del empaque si se encontró
                processedItem.packaging = packagingCache[packagingName];
            }

            processedCollection.push(processedItem);
        }

        return processedCollection;
    }


    async storeFileInRegistry({ buffer, company_id, user }) {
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

    async bulkOps(collection, company_id) {
        try {
            let bulkOps = []
            if (Array.isArray(collection) && (collection.length >= 1)) {
                let insertOps = collection.filter(item => Boolean(item?.consecutive) === false)
                // let updateOps = collection.filter(item => Boolean(item?.consecutive) === true)
                const Consecutive = require("../../../classes/Consecutive")
                const consecutiveInstance = new Consecutive({ mongoose_model: require("../../../database/models/Product") })
                const initial_consecutive = await consecutiveInstance.assign(company_id)

                insertOps = insertOps.map((item, index) => {
                    const ops = {
                        insertOne: {
                            document: { ...item, consecutive: (initial_consecutive + index), company: company_id }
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

    async bulkWrite(bulkOps) {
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

    async exec(payload) {
        
        try {
            const { data, company_id, user } = (payload || {})
            const base64 = this.validate(data)
            const products_collection = this.getData(base64)
            const normalize_data = this.clearFields(products_collection)
            console.log("🚀 ~ file: BulkProducts.js:240 ~ normalize_data:", normalize_data)
            // Resolver referencias por nombre (empaques, categorías, etc.)
            const resolvedData = await this.resolveReferences(normalize_data, company_id)
            console.log("🚀 ~ file: BulkProducts.js:240 ~ resolvedData:", resolvedData)
            const collection = this.validateItems(resolvedData)
            console.log("🚀 ~ file: BulkProducts.js:240 ~ collection:", collection)
            const bulkOps = await this.bulkOps(collection, company_id)
            const bulkWrite = await this.bulkWrite(bulkOps)
            const buffer = Buffer.from(data, "base64");
            this.storeFileInRegistry({ buffer, company_id, user })

            // Limpiar el caché de productos en Redis para asegurar que se obtengan datos actualizados
            try {
                const cacheKey = `${company_id}:pos_products`;
                await Redis.delete(cacheKey);
            } catch (cacheError) {
                console.error('Error al limpiar el caché de productos:', cacheError);
            }

            return {
                success: true,
                message: 'Productos cargados exitosamente',
                payload: {
                    total: collection.length,
                    created: bulkWrite?.insertedCount || 0,
                    updated: bulkWrite?.modifiedCount || 0,
                    failed: collection.length - ((bulkWrite?.insertedCount || 0) + (bulkWrite?.modifiedCount || 0))
                }
            }
        } catch (error) {
            throw error
        }
    }

}
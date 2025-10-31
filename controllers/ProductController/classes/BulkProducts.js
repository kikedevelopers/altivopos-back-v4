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
            "categoria": "category",
            "proveedor": "provider",
            "empaque": "packaging",
            "stock": "stock",
            "stock_minimo": "min_stock",
            "codigo_sku": "skucode",
            "codigo_de_barras": "barcode", // Corregido de codigo_de_barra a codigo_de_barras
            "codigo_de_barra": "barcode",  // Mantenemos la versión anterior para compatibilidad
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
                category: true, // Agregamos el campo category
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

                // Procesar precios usando el objeto original y calcular profit/porcentaje
                const prices = this.normalizePrices(item, item['costo'] || item['cost'])
                new_object.prices = prices
                new_object.min_stock = item['stock_minimo'] || item['min_stock']

                // Asegurar que los campos skucode y barcode se conserven
                if (!new_object.skucode && (item['codigo_sku'] || item['skucode'])) {
                    new_object.skucode = item['codigo_sku'] || item['skucode'] || ""
                }

                if (!new_object.barcode && (item['codigo_de_barra'] || item['codigo_de_barras'] || item['barcode'])) {
                    const raw = item['codigo_de_barra'] || item['codigo_de_barras'] || item['barcode']
                    const normalized = String(raw).trim()
                    if (normalized) {
                        new_object.barcode = normalized
                    }
                }

                // Si el barcode queda vacío, eliminar el campo para no violar el índice único parcial
                if (typeof new_object.barcode === 'string' && new_object.barcode.trim() === '') {
                    delete new_object.barcode
                }

                if (new_object.isCompound === undefined) {
                    const tipoProducto = String(item['tipo_producto'] || '').toLowerCase()
                    new_object.isCompound = tipoProducto === 'compuesto' || tipoProducto === 'true' || tipoProducto === '1'
                }

                // Permitir productos sin precios o con precios en 0
                if (prices.length === 0) {
                    // Agregar al menos un precio por defecto en 0 si no hay precios
                    new_object.prices = [{ sale_price: 0, profit: 0, percentage: 0 }]
                }

                new_collection.push(new_object)
            }
        }
        return new_collection
    }

    /**
    * Busca un empaque por nombre o lo crea si no existe
    * @param {string} packagingName - Nombre del empaque a buscar o crear
    * @param {string} company_id - ID de la compañía
    * @param {Object} user - Información del usuario
    * @returns {Promise<string|null>} - ID del empaque o null si hay error
    */
    async findPackagingByName(packagingName, company_id, user) {
        try {
            if (!packagingName || !company_id) {
                return undefined;
            }

            const normalizedName = String(packagingName).trim();

            if (!normalizedName) {
                return undefined;
            }

            const PackagingModel = require('../../../database/models/Packaging');
            let packaging = await PackagingModel.findOne({
                name: { $regex: new RegExp(`^${normalizedName}$`, 'i') }, // Búsqueda case-insensitive
                company: company_id
            });

            if (packaging) {
                return packaging._id.toString();
            }

            // Crear directamente el empaque
            packaging = await PackagingModel.create({
                name: normalizedName,
                value: 1, // El value es el nombre en mayúsculas
                company: company_id,
                created_by: user ? {
                    _id: user._id,
                    name: `${user.name} ${user.last_name || ''}`.trim()
                } : undefined
            });

            return packaging._id.toString();
        } catch (error) {
            return undefined;
        }
    }
    /**
    * Busca una categoría por nombre o la crea si no existe
    * @param {string} categoryName - Nombre de la categoría a buscar o crear
    * @param {string} company_id - ID de la compañía
    * @param {Object} user - Información del usuario
    * @returns {Promise<string|null>} - ID de la categoría o null si hay error
    */
    async findOrCreateCategoryByName(categoryName, company_id, user) {
        try {
            if (!categoryName || !company_id || !user) {
                return null;
            }

            const normalizedName = String(categoryName).trim();

            // Buscar la categoría en la base de datos
            const CategoryModel = require('../../../database/models/Category');
            let category = await CategoryModel.findOne({
                name: { $regex: new RegExp(`^${normalizedName}$`, 'i') }, // Búsqueda case-insensitive
                company: company_id,
                isArchived: false
            });

            if (category) {
                return category._id.toString();
            }

            category = await CategoryModel.create({
                name: normalizedName,
                company: company_id,
                created_by: {
                    _id: user._id,
                    name: `${user.name} ${user.last_name || ''}`.trim()
                },
                isArchived: false
            });

            return category._id.toString();
        } catch (error) {
            return null;
        }
    }

    /**
    * Procesa los datos de productos para resolver referencias por nombre
    * @param {Array} collection - Colección de productos a procesar
    * @param {string} company_id - ID de la compañía
    * @param {Object} user - Información del usuario
    * @returns {Promise<Array>} - Colección de productos con referencias resueltas
    */
    async resolveReferences(collection, company_id, user) {
        if (!Array.isArray(collection) || collection.length === 0) return collection;

        const processedCollection = [];
        const packagingCache = {}; // Cache para evitar búsquedas repetidas de empaques
        const categoryCache = {}; // Cache para evitar búsquedas repetidas de categorías

        for (const item of collection) {
            const processedItem = { ...item };

            // Procesar el campo de empaque si existe
            if (processedItem.packaging && !this.isValidObjectId(processedItem.packaging)) {
                const packagingName = processedItem.packaging;

                // Verificar si ya tenemos este empaque en caché
                if (!packagingCache[packagingName]) {
                    packagingCache[packagingName] = await this.findPackagingByName(packagingName, company_id, user);
                }

                if (packagingCache[packagingName] === undefined) {
                    delete processedItem.packaging;
                } else {
                    processedItem.packaging = packagingCache[packagingName];
                }
            }

            // Procesar el campo de categoría si existe
            if (processedItem.category && !this.isValidObjectId(processedItem.category)) {
                const categoryName = processedItem.category;

                // Verificar si ya tenemos esta categoría en caché
                if (!categoryCache[categoryName]) {
                    categoryCache[categoryName] = await this.findOrCreateCategoryByName(categoryName, company_id, user);
                }

                // Asignar el ID de la categoría
                processedItem.category = categoryCache[categoryName];
            }

            // Eliminar el campo provider si existe, ya que no lo vamos a procesar
            if (processedItem.provider) {
                delete processedItem.provider;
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
                // Buscar productos existentes por nombre y por código de barras
                const productNames = collection.map(item => item.name);
                const barcodes = collection
                    .map(item => (item.barcode ? String(item.barcode).trim() : ''))
                    .filter(bc => Boolean(bc));

                const [existingByName, existingByBarcode] = await Promise.all([
                    this.model_product.find({ company: company_id, name: { $in: productNames } }).lean(),
                    (barcodes.length > 0
                        ? this.model_product.find({ company: company_id, barcode: { $in: barcodes } }).lean()
                        : Promise.resolve([])
                    )
                ])

                // Mapas para búsqueda rápida
                const existingByNameMap = {};
                existingByName.forEach(product => { existingByNameMap[product.name] = product; });

                const existingByBarcodeMap = {};
                existingByBarcode.forEach(product => { if (product.barcode) existingByBarcodeMap[String(product.barcode).trim()] = product; });

                // Separar productos en nuevos y existentes
                let newProducts = [];
                let updateProducts = [];

                collection.forEach(item => {
                    const bc = item.barcode ? String(item.barcode).trim() : ''
                    const byBarcode = bc ? (existingByBarcodeMap[bc] || null) : null
                    const byName = existingByNameMap[item.name] || null

                    const target = byBarcode || byName
                    if (target) {
                        updateProducts.push({ item, existingProduct: target })
                    } else {
                        newProducts.push(item)
                    }
                })

                // Validar que no existan barcodes duplicados en la misma plantilla
                const seen = new Set()
                const duplicates = []
                for (const it of newProducts) {
                    const bc = it.barcode ? String(it.barcode).trim() : ''
                    if (!bc) continue
                    if (seen.has(bc)) duplicates.push(bc)
                    else seen.add(bc)
                }
                if (duplicates.length > 0) {
                    throw new this.HttpError(`Códigos de barras duplicados en la plantilla: ${[...new Set(duplicates)].join(', ')}`, 400, 'VALIDATION_ERROR')
                }

                // Crear operaciones de inserción para productos nuevos
                if (newProducts.length > 0) {
                    const Consecutive = require("../../../classes/Consecutive")
                    const consecutiveInstance = new Consecutive({ mongoose_model: require("../../../database/models/Product") })
                    // Usar assignRange para reservar un rango completo de consecutivos
                    const initial_consecutive = await consecutiveInstance.assignRange(company_id, newProducts.length)

                    const insertOps = newProducts.map((item, index) => {
                        const document = { ...item, consecutive: (initial_consecutive + index), company: company_id }
                        // Evitar guardar barcode vacío
                        if (!document.barcode || String(document.barcode).trim() === '') {
                            delete document.barcode
                        } else {
                            document.barcode = String(document.barcode).trim()
                        }
                        return { insertOne: { document } }
                    });

                    bulkOps = [...insertOps];
                }

                // Crear operaciones de actualización para productos existentes
                if (updateProducts.length > 0) {
                    const updateOps = updateProducts.map(({ item, existingProduct }) => {
                        // Construir $set sin barcode vacío
                        const set = {
                            name: item.name,
                            description: item.description,
                            stock: item.stock,
                            min_stock: item.min_stock,
                            skucode: item.skucode,
                            cost: item.cost,
                            prices: item.prices,
                            isCompound: item.isCompound,
                            category: item.category,
                            packaging: item.packaging,
                        }
                        const bc = item.barcode ? String(item.barcode).trim() : ''
                        if (bc) set.barcode = bc

                        return {
                            updateOne: {
                                filter: { _id: existingProduct._id },
                                update: { $set: set }
                            }
                        }
                    });

                    bulkOps = [...bulkOps, ...updateOps];
                }
            }
            return bulkOps;
        } catch (error) {
            throw error;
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

            const resolvedData = await this.resolveReferences(normalize_data, company_id, user)
            const collection = this.validateItems(resolvedData)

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
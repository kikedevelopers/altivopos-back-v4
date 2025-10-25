const SaveVariantRecipe = require('./SaveVariantRecipe');

module.exports = class SaveProduct {
    // Dependencias privadas usando campos privados de clase (ES2022)
    #model_product = require('../../../database/models/Product');
    #mongoose = require('mongoose');
    #isValidObjectId = this.#mongoose.isValidObjectId;
    #HttpError = require('../../../classes/HttpError');
    #Files = require('../../../classes/Files');
    #getEnv = require('../../../utils/getEnv');
    #Redis = require('../../../classes/Redis');

    // Constantes para validaciones
    #MAX_IMAGE_SIZE = 1024 * 1024; // 1MB por imagen
    #MAX_IMAGES = 5; // Máximo 5 imágenes por producto

    constructor() { }

    /**
     * Valida si un nombre de producto ya existe para una compañía
     * @param {string} name - Nombre del producto
     * @param {string} company_id - ID de la compañía
     * @returns {Promise<boolean>} - true si el producto ya existe
     */
    async #validateProductName(name, company_id) {
        if (!name || !company_id) return false;

        const existingProduct = await this.#model_product.findOne({
            name,
            company: company_id
        }, { _id: 1 }).lean();

        return !!existingProduct;
    }

    /**
     * Valida las imágenes del producto (tamaño y cantidad)
     * @param {Array} files - Archivos a procesar
     * @throws {HttpError} - Error si no cumple las validaciones
     */
    #validateImages(files) {
        if (!Array.isArray(files) || files.length === 0) return;

        // Verificar cantidad máxima de imágenes
        if (files.length > this.#MAX_IMAGES) {
            throw new this.#HttpError(`No se pueden subir más de ${this.#MAX_IMAGES} imágenes por producto.`, 400, 'MAX_IMAGES_EXCEEDED');
        }

        // Verificar tamaño de cada imagen
        const oversizedFiles = files.filter(file => {
            // Si el archivo tiene buffer, usamos su longitud, sino verificamos size
            const fileSize = file.buffer ? file.buffer.length : (file.size || 0);
            return fileSize > this.#MAX_IMAGE_SIZE;
        });

        if (oversizedFiles.length > 0) {
            throw new this.#HttpError('Cada imagen no debe superar 1MB de tamaño.', 400, 'MAX_FILE_SIZE_EXCEEDED');
        }

        // Verificar tamaño total
        const totalSize = files.reduce((sum, file) => {
            const fileSize = file.buffer ? file.buffer.length : (file.size || 0);
            return sum + fileSize;
        }, 0);

        if (totalSize > this.#MAX_IMAGES * this.#MAX_IMAGE_SIZE) {
            throw new this.#HttpError('El tamaño total de las imágenes no debe superar 5MB.', 400, 'MAX_TOTAL_SIZE_EXCEEDED');
        }
    }

    /**
     * Procesa y sube imágenes al bucket con optimizaciones
     * @param {Object} options - Opciones de procesamiento
     * @returns {Promise<Object>} - Resultado del procesamiento
     */
    async #processImages({ files, company_id, product_id }) {
        if (!Array.isArray(files) || files.length === 0) return { success: true, data: [] };

        // Validar imágenes
        this.#validateImages(files);

        // Preparamos las imágenes para procesamiento en batch
        const fileModelsPromises = files.map(async (file, index) => {
            const fileModel = await this.#Files.createFileModel(file);

            // Generar nombre único con índice para preservar orden
            return {
                ...fileModel,
                filename: `${(index + 1)}_${fileModel.filename}`,
                metadata: {
                    file_real_name: file.filename,
                    company: company_id,
                    product: product_id,
                    thumbnail: true, // Marcamos para generar thumbnail
                    index // Preservamos el orden de las imágenes
                }
            };
        });

        // Procesamos todas las imágenes en paralelo
        const fileModels = await Promise.all(fileModelsPromises);

        // Creamos una instancia de Files y guardamos en batch
        const bucketFs = new this.#Files();
        const results = await bucketFs.saveMany(fileModels);

        // Verificamos resultados
        const successfulUploads = results.filter(r => r.status === 'fulfilled').map(r => ({
            _id: r.value._id,
            filename: r.value.filename,
            url: `/${r.value._id}`, // URL directa para acceso rápido
            thumbnail: `/${r.value._id}/thumbnail`, // URL para thumbnail
            metadata: r.value.metadata || {}
        }));

        const failedUploads = results.filter(r => r.status === 'rejected');

        if (failedUploads.length > 0 && successfulUploads.length === 0) {
            throw new this.#HttpError('Error al subir las imágenes.', 500, 'IMAGE_UPLOAD_ERROR');
        }

        return {
            success: failedUploads.length === 0,
            data: successfulUploads,
            failedFiles: failedUploads.length
        };
    }

    /**
 * Valida si un código de barras ya existe para otra compañía
 * @param {string} barcode - Código de barras a validar
 * @param {string} company_id - ID de la compañía
 * @returns {Promise<Object|null>} - Producto existente o null
 */
    async #validateBarcodeUniqueness(barcode, company_id) {
        if (!barcode || String(barcode).trim() === '') return null;

        const normalizedBarcode = String(barcode).trim();

        const existingProduct = await this.#model_product.findOne({
            barcode: normalizedBarcode,
            company: company_id
        }, { _id: 1, name: 1, consecutive: 1 }).lean();

        return existingProduct;
    }

    /**
     * Método principal para guardar un producto
     * @param {Object} payload - Datos del producto
     * @returns {Promise<Object>} - Producto creado
     */
    async exec(payload = {}) {
        let fileIds = [];
        let session = null;

        try {
            // Extraer datos del payload
            const {
                name, description, stock, min_stock, skucode, barcode,
                cost, prices, consecutive, recipes, isCompound, files,
                company_id, category, packaging, variant_recipes = []
            } = (payload || {});

            // Validar nombre único de producto por compañía
            const productExists = await this.#validateProductName(name, company_id);
            if (productExists) {
                throw new this.#HttpError(`Ya existe un producto con el nombre "${name}" en esta compañía.`, 400, 'DUPLICATE_PRODUCT_NAME');
            }

            // NUEVA VALIDACIÓN: Barcode único
            if (barcode) {
                const barcodeExists = await this.#validateBarcodeUniqueness(barcode, company_id);
                if (barcodeExists) {
                    throw new this.#HttpError(
                        `El código de barras "${barcode}" ya está asignado al producto "${barcodeExists.name}" (Consecutivo: ${barcodeExists.consecutive}).`,
                        400,
                        'DUPLICATE_BARCODE'
                    );
                }
            }

            // Iniciar transacción si hay archivos o variantes de recetas
            const useTransaction = (Array.isArray(files) && files.length > 0) ||
                (Array.isArray(variant_recipes) && variant_recipes.length > 0);

            if (useTransaction) {
                session = await this.#mongoose.startSession();
                session.startTransaction();
            }

            // Si es compuesto, calcular costo a partir de recetas (todas las unidades en gramos)
            let computedCost = cost;
            if (isCompound === true && Array.isArray(recipes) && recipes.length > 0) {
                const ids = recipes
                    .filter(r => r && this.#isValidObjectId(r.item_id) && typeof r.units === 'number' && r.units > 0)
                    .map(r => r.item_id);
                if (ids.length > 0) {
                    const findOpts = useTransaction ? { session } : {};
                    const simples = await this.#model_product.find(
                        { _id: { $in: ids }, company: company_id },
                        { _id: 1, cost: 1 }
                    ).lean(findOpts);
                    const costMap = new Map(simples.map(p => [String(p._id), Number(p.cost) || 0]));
                    computedCost = recipes.reduce((sum, r) => {
                        const c = costMap.get(String(r.item_id)) || 0;
                        const u = typeof r.units === 'number' ? r.units : 0;
                        return sum + (u * c);
                    }, 0);
                    // Redondeo simple a 2 decimales
                    computedCost = Math.round((computedCost + Number.EPSILON) * 100) / 100;
                }
            }

            // Crear producto (usando operación atómica)
            const productData = {
                name, consecutive, description, stock, min_stock,
                skucode, barcode, cost: (isCompound ? computedCost : cost), prices, recipes,
                category, isCompound, company: company_id, packaging
            };

            const result = useTransaction
                ? await this.#model_product.create([productData], { session })
                : await this.#model_product.create(productData);

            // Extraer producto creado
            const product = useTransaction ? (result || [])[0] : result;

            if (!this.#isValidObjectId(product?._id)) {
                throw new this.#HttpError('Error al registrar el producto.', 500, 'PRODUCT_CREATION_ERROR');
            }

            // Procesar variantes de recetas si existen
            if (Array.isArray(variant_recipes) && variant_recipes.length > 0) {
                try {
                    // Preparar las variantes con la referencia al producto
                    const variantsToSave = variant_recipes.map(variant => ({
                        name: variant.name,
                        company: company_id,
                        // Agregar el producto actual como producto principal
                        product: product._id,
                        // Los items ahora son strings (tags), no IDs de productos
                        items: Array.isArray(variant.items) && variant.items.length > 0
                            ? variant.items.filter(item => typeof item === 'string' && item.trim() !== '')
                            : []
                    }));

                    // Filtrar variantes que no tengan items válidos
                    const validVariants = variantsToSave.filter(v => v.items.length > 0);

                    if (validVariants.length > 0) {
                        // Guardar las variantes usando la clase SaveVariantRecipe
                        const saveVariantRecipe = new SaveVariantRecipe();
                        const savedVariants = await saveVariantRecipe.saveMany(validVariants, { session });

                        // Extraer IDs de las variantes guardadas
                        const variantIds = savedVariants.map(variant => variant._id);

                        // Actualizar el producto con las referencias a las variantes
                        await this.#model_product.updateOne(
                            { _id: product._id },
                            { $set: { variant_recipes: variantIds } },
                            useTransaction ? { session } : {}
                        );

                        // Actualizar el producto en memoria
                        product.variant_recipes = variantIds;
                    }
                } catch (variantError) {
                    throw new this.#HttpError(`Error al guardar las variantes de recetas: ${variantError.message}`, 500, 'VARIANT_SAVE_ERROR');
                }
            }

            // Procesar imágenes si existen
            if (Array.isArray(files) && files.length > 0) {
                const imageResult = await this.#processImages({
                    company_id,
                    files,
                    product_id: product._id
                });

                const { success, data } = imageResult;

                if (success) {
                    // Extraer datos importantes de las imágenes
                    fileIds = data.map(file => file._id);

                    // Guardar referencias optimizadas en el producto
                    const imageReferences = data.map(file => ({
                        _id: file._id.toString(),
                        url: file.url,
                        thumbnail: file.thumbnail,
                        order: file.metadata?.index || 0
                    }));

                    // Actualizar producto con referencias a imágenes
                    await this.#model_product.updateOne(
                        { _id: product._id },
                        { $set: { images: imageReferences } },
                        useTransaction ? { session } : {}
                    );

                    // Actualizar el producto en memoria
                    product.images = imageReferences;
                } else {
                    // En caso de error, guardar IDs para limpieza
                    fileIds = data.map(file => file._id);
                    throw new this.#HttpError('Error al registrar las imágenes del producto.', 500, 'IMAGE_PROCESSING_ERROR');
                }
            }

            // Confirmar transacción si se está usando
            if (useTransaction) {
                await session.commitTransaction();
            }

            // Limpiar el caché de productos en Redis para asegurar que se obtengan datos actualizados
            try {
                const cacheKey = `${company_id}:pos_products`;
                await this.#Redis.delete(cacheKey);
            } catch (cacheError) {
                console.error('Error al limpiar el caché de productos:', cacheError);
            }

            return product;

        } catch (error) {
            // Rollback: Abortar transacción si existe
            if (session) {
                await session.abortTransaction();
            }

            // Eliminar archivos subidos en caso de error
            if (fileIds.length > 0) {
                try {
                    const fs = new this.#Files();
                    await fs.deleteMany(fileIds);
                } catch (cleanupError) {
                    console.error('Error al limpiar archivos:', cleanupError);
                }
            }

            throw error;

        } finally {
            // Cerrar sesión si se abrió
            if (session) {
                await session.endSession();
            }
        }
    }
}
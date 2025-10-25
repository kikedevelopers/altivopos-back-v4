module.exports = class UpdateProduct {
    constructor() {
        this.model_product = require('../../../database/models/Product');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.getEnv = require('../../../utils/getEnv');
        this.Redis = require('../../../classes/Redis');
        this.SaveVariantRecipe = require('./SaveVariantRecipe');
        this.Files = require('../../../classes/Files');
    }

    /**
     * Procesa las variantes de recetas para un producto
     * @param {Array} variant_recipes - Array de variantes de recetas
     * @param {string} product_id - ID del producto
     * @param {string} company_id - ID de la compañía
     * @param {Object} options - Opciones adicionales
     * @param {mongoose.ClientSession} options.session - Sesión de MongoDB para transacciones
     * @returns {Promise<Array>} - Array de IDs de variantes procesadas
     * @private
     */
    async #processVariantRecipes(variant_recipes = [], product_id, company_id, options = {}) {
        if (!Array.isArray(variant_recipes) || variant_recipes.length === 0) {
            return [];
        }

        const { session } = options;

        try {
            // Preparar las variantes con la referencia al producto
            const variantsToSave = variant_recipes.map(variant => ({
                name: variant.name,
                company: company_id,
                product: product_id,
                // Los items ahora son strings (tags), no IDs de productos
                items: Array.isArray(variant.items) && variant.items.length > 0
                    ? variant.items.filter(item => typeof item === 'string' && item.trim() !== '')
                    : []
            }));

            // Filtrar variantes que no tengan items válidos
            const validVariants = variantsToSave.filter(v => v.items.length > 0);

            if (validVariants.length === 0) {
                return [];
            }

            // Guardar las variantes usando la clase SaveVariantRecipe
            const saveVariantRecipe = new this.SaveVariantRecipe();
            const savedVariants = await saveVariantRecipe.saveMany(validVariants, { session });

            // Extraer IDs de las variantes guardadas
            return savedVariants.map(variant => variant._id);
        } catch (error) {
            throw new this.HttpError(`Error al procesar las variantes de recetas: ${error.message}`, 500, 'VARIANT_PROCESSING_ERROR');
        }
    }

    /**
     * Valida si un código de barras ya existe para otro producto
     * @param {string} barcode - Código de barras a validar
     * @param {string} company_id - ID de la compañía
     * @param {string} product_id - ID del producto actual (para excluirlo)
     * @returns {Promise<Object|null>} - Producto existente o null
    */
    async #validateBarcodeUniqueness(barcode, company_id, product_id) {
        if (!barcode || String(barcode).trim() === '') return null;

        const normalizedBarcode = String(barcode).trim();

        const existingProduct = await this.model_product.findOne({
            barcode: normalizedBarcode,
            company: company_id,
            _id: { $ne: product_id } // Excluir el producto actual
        }, { _id: 1, name: 1, consecutive: 1 }).lean();

        return existingProduct;
    }

    async exec(payload = {}) {
        const session = await require('mongoose').startSession()
        await session.startTransaction();

        try {
            const { product_id, name, description, stock, min_stock, skucode, barcode, cost, prices, recipes, isCompound, category, company_id, variant_recipes, files } = (payload || {})


            // NUEVA VALIDACIÓN: Barcode único
            if (barcode) {
                const barcodeExists = await this.#validateBarcodeUniqueness(barcode, company_id, product_id);
                if (barcodeExists) {
                    throw new this.HttpError(
                        `El código de barras "${barcode}" ya está asignado al producto "${barcodeExists.name}" (Consecutivo: ${barcodeExists.consecutive}).`,
                        400,
                        'DUPLICATE_BARCODE'
                    );
                }
            }

            // Procesar variantes de recetas si existen
            let processedVariants = [];
            if (Array.isArray(variant_recipes) && variant_recipes.length > 0) {
                processedVariants = await this.#processVariantRecipes(
                    variant_recipes,
                    product_id,
                    company_id,
                    { session }
                );
            }

            // Si es compuesto, recalcular costo con base en recetas (units en gramos)
            let computedCost = cost;
            if (isCompound === true && Array.isArray(recipes) && recipes.length > 0) {
                const ids = recipes
                    .filter(r => r && this.isValidObjectId(r.item_id) && typeof r.units === 'number' && r.units > 0)
                    .map(r => r.item_id);
                if (ids.length > 0) {
                    const simples = await this.model_product.find(
                        { _id: { $in: ids }, company: company_id },
                        { _id: 1, cost: 1 },
                        { session }
                    ).lean();
                    const costMap = new Map(simples.map(p => [String(p._id), Number(p.cost) || 0]));
                    computedCost = recipes.reduce((sum, r) => {
                        const c = costMap.get(String(r.item_id)) || 0;
                        const u = typeof r.units === 'number' ? r.units : 0;
                        return sum + (u * c);
                    }, 0);
                    computedCost = Math.round((computedCost + Number.EPSILON) * 100) / 100;
                }
            }

            // Procesar imágenes si vienen en el payload
            let imageReferences = undefined;
            if (Array.isArray(files) && files.length > 0) {
                // Crear modelos de archivo
                const fileModels = await Promise.all(files.map(async (file, index) => {
                    const fileModel = await this.Files.createFileModel(file);
                    return {
                        ...fileModel,
                        filename: `${(index + 1)}_${fileModel.filename}`,
                        metadata: {
                            file_real_name: file.filename,
                            company: company_id,
                            product: product_id,
                            thumbnail: true,
                            index
                        }
                    };
                }));

                // Guardar en GridFS
                const bucketFs = new this.Files();
                const results = await bucketFs.saveMany(fileModels);
                const successfulUploads = results.filter(r => r.status === 'fulfilled').map(r => ({
                    _id: r.value._id,
                    filename: r.value.filename,
                    url: `/${r.value._id}`,
                    thumbnail: `/${r.value._id}/thumbnail`,
                    metadata: r.value.metadata || {}
                }));

                if (successfulUploads.length > 0) {
                    imageReferences = successfulUploads.map(file => ({
                        _id: file._id.toString(),
                        url: file.url,
                        thumbnail: file.thumbnail,
                        order: file.metadata?.index || 0
                    }));
                }
            }

            // Construir $set base
            const setData = {
                name,
                description,
                stock,
                min_stock,
                skucode,
                barcode,
                cost: (isCompound ? computedCost : cost),
                prices,
                recipes,
                isCompound,
                category,
                variant_recipes: processedVariants,
            };

            // Incluir imágenes si se procesaron
            if (imageReferences) {
                setData.images = imageReferences;
            }

            // Actualizar producto
            const result = await this.model_product.findOneAndUpdate({ _id: product_id, company: company_id }, {
                $set: setData
            }, { new: true, session })

            if (this.isValidObjectId(result?._id) === false) throw new this.HttpError('Error al actualizar el producto.', 404, 'UNFINISHED_OPERATION')

            await session.commitTransaction();

            // Limpiar el caché de productos en Redis para asegurar que se obtengan datos actualizados
            try {
                const cacheKey = `${company_id}:pos_products`;
                await this.Redis.delete(cacheKey);
            } catch (cacheError) {
                console.error('Error al limpiar el caché de productos:', cacheError);
            }

            return result
        } catch (error) {
            await session.abortTransaction()
            throw error
        } finally {
            await session.endSession()
        }
    }
}
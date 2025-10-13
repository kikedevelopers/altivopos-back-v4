const mongoose = require('mongoose');
const HttpError = require('../../../classes/HttpError');
const VariantRecipeModel = require('../../../database/models/VariantRecipes');

module.exports = class SaveVariantRecipe {
    #isValidObjectId = mongoose.isValidObjectId;
    #HttpError = HttpError;

    /**
     * Guarda una variante de receta
     * @param {Object} payload - Datos de la variante de receta
     * @param {string} payload.name - Nombre de la variante
     * @param {string} payload.company - ID de la compañía
     * @param {string} payload.product - ID del producto principal (padre)
     * @param {Array} payload.items - Array de IDs de productos asociados
     * @param {Object} options - Opciones adicionales
     * @param {mongoose.ClientSession} options.session - Sesión de MongoDB para transacciones
     * @returns {Promise<Object>} - Variante de receta creada
     */
    async exec(payload = {}, options = {}) {
        try {
            const { name, company, product, items = [] } = payload;
            const { session } = options;

            // Validaciones básicas
            if (!name || typeof name !== 'string') {
                throw new this.#HttpError('El nombre de la variante es requerido', 400, 'VARIANT_NAME_REQUIRED');
            }

            if (!this.#isValidObjectId(company)) {
                throw new this.#HttpError('ID de compañía inválido', 400, 'INVALID_COMPANY_ID');
            }

            // Validar el ID del producto principal si se proporciona
            if (product && !this.#isValidObjectId(product)) {
                throw new this.#HttpError('ID de producto principal inválido', 400, 'INVALID_PRODUCT_ID');
            }

            // Validar que items sea un array de strings (tags)
            if (!Array.isArray(items)) {
                throw new this.#HttpError('Los items deben ser un array', 400, 'INVALID_ITEMS_FORMAT');
            }

            if (items.length === 0) {
                throw new this.#HttpError('Debe proporcionar al menos un item', 400, 'NO_ITEMS_PROVIDED');
            }

            // Verificar que todos los items sean strings válidos
            const invalidItems = items.filter(item => typeof item !== 'string' || item.trim() === '');
            if (invalidItems.length > 0) {
                throw new this.#HttpError('Todos los items deben ser strings no vacíos', 400, 'INVALID_ITEMS');
            }

            // Se eliminó la validación de nombre duplicado para permitir variantes con el mismo nombre
            // Esta modificación permite que diferentes productos puedan tener variantes con nombres idénticos

            // Crear la variante
            const variantData = {
                name,
                company,
                items,
                isArchived: false
            };

            // Agregar el producto principal si se proporciona
            if (product) {
                variantData.product = product;
            }

            // Usar la sesión si está disponible para mantener la transacción
            const variant = session 
                ? await VariantRecipeModel.create([variantData], { session })
                : await VariantRecipeModel.create(variantData);

            // Extraer la variante creada si se usó una sesión
            return session ? variant[0] : variant;

        } catch (error) {
            // Propagar el error para que sea manejado por el llamador
            throw error;
        }
    }

    /**
     * Guarda múltiples variantes de recetas en una sola operación
     * @param {Array} variants - Array de variantes a guardar
     * @param {Object} options - Opciones adicionales
     * @param {mongoose.ClientSession} options.session - Sesión de MongoDB para transacciones
     * @returns {Promise<Array>} - Variantes creadas
     */
    async saveMany(variants = [], options = {}) {
        if (!Array.isArray(variants) || variants.length === 0) {
            return [];
        }

        const { session } = options;
        const results = [];

        try {
            // Procesar cada variante
            for (const variant of variants) {
                const savedVariant = await this.exec(variant, { session });
                results.push(savedVariant);
            }

            return results;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Añade tags a variantes existentes
     * @param {Object} payload - Datos para añadir tags
     * @param {Array} payload.tags - Tags (strings) a añadir
     * @param {Array} payload.variant_ids - IDs de las variantes a las que añadir los tags
     * @param {Object} options - Opciones adicionales
     * @param {mongoose.ClientSession} options.session - Sesión de MongoDB para transacciones
     * @returns {Promise<Array>} - Variantes actualizadas
     */
    async addTagsToVariants(payload = {}, options = {}) {
        try {
            const { tags = [], variant_ids = [] } = payload;
            const { session } = options;

            // Validaciones básicas
            if (!Array.isArray(tags) || tags.length === 0) {
                throw new this.#HttpError('Debe proporcionar al menos un tag', 400, 'NO_TAGS_PROVIDED');
            }

            // Verificar que todos los tags sean strings válidos
            const invalidTags = tags.filter(tag => typeof tag !== 'string' || tag.trim() === '');
            if (invalidTags.length > 0) {
                throw new this.#HttpError('Todos los tags deben ser strings no vacíos', 400, 'INVALID_TAGS');
            }

            if (!Array.isArray(variant_ids) || variant_ids.length === 0) {
                throw new this.#HttpError('Debe proporcionar al menos una variante', 400, 'NO_VARIANTS_PROVIDED');
            }

            // Verificar que todos los IDs de variantes sean válidos
            const invalidVariants = variant_ids.filter(id => !this.#isValidObjectId(id));
            if (invalidVariants.length > 0) {
                throw new this.#HttpError('Uno o más IDs de variantes son inválidos', 400, 'INVALID_VARIANT_IDS');
            }

            // Actualizar cada variante para añadir los tags al array de items
            const updateOperations = variant_ids.map(variant_id => ({
                updateOne: {
                    filter: { _id: variant_id },
                    update: { $addToSet: { items: { $each: tags } } },
                    session
                }
            }));

            // Ejecutar todas las actualizaciones en una operación bulkWrite
            const result = await VariantRecipeModel.bulkWrite(updateOperations, { session });

            // Obtener las variantes actualizadas
            const updatedVariants = await VariantRecipeModel.find(
                { _id: { $in: variant_ids } },
                null,
                session ? { session } : {}
            );

            return updatedVariants;
        } catch (error) {
            throw error;
        }
    }
}

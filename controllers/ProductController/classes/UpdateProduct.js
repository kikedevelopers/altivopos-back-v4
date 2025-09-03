module.exports = class UpdateProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.getEnv = require('../../../utils/getEnv');
        this.Redis = require('../../../classes/Redis');
        this.SaveVariantRecipe = require('./SaveVariantRecipe');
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
                items: Array.isArray(variant.items) && variant.items.length > 0 
                    ? [...variant.items] 
                    : []
            }));

            // Guardar las variantes usando la clase SaveVariantRecipe
            const saveVariantRecipe = new this.SaveVariantRecipe();
            const savedVariants = await saveVariantRecipe.saveMany(variantsToSave, { session });

            // Extraer IDs de las variantes guardadas
            return savedVariants.map(variant => variant._id);
        } catch (error) {
            throw new this.HttpError(`Error al procesar las variantes de recetas: ${error.message}`, 500, 'VARIANT_PROCESSING_ERROR');
        }
    }

    async exec(payload={}){
        const  session = await require('mongoose').startSession()
        await session.startTransaction();

        try {
            const { product_id, name, description, stock, min_stock, skucode, barcode, cost, prices, recipes, isCompound, category, company_id, variant_recipes, sell_out_of_stock } = (payload || {})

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

            // Actualizar producto
            const result = await this.model_product.findOneAndUpdate({ _id: product_id, company: company_id },{
                $set: { 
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
                    sell_out_of_stock
                }
            }, { new: true, session })

            if( this.isValidObjectId(result?._id) === false ) throw new this.HttpError('Error al actualizar el producto.', 404, 'UNFINISHED_OPERATION')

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
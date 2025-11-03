module.exports = class FindProducts {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../classes/HttpError')
        this.model_product = require('../../../database/models/Product')
    }

    #QueryConstructor = require('../../../classes/QueryConstructor')

    async all({ company_id, archived="0", compound, select_fields="" }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

        const QUERY = {
            company: company_id,
            isArchived: this.#validateBoleanParam(archived),
            ...this.#isCompound(compound)
        }
        const select_default = { updatedAt: 0, company: 0, recipes: 0 }
        const select = this.#QueryConstructor.selectField(select_fields, select_default)

        const product = await this.model_product.find(QUERY)
            .select(select)
            .populate({
                path: 'variant_recipes',
                select: { name: 1, _id: 1, items: 1, product: 1 },
                match: { isArchived: false },
            })
            .populate({
                path: 'packaging',
                select: { name: 1, value: 1, _id: 1 },
                match: { isArchived: false }
            })
            .populate({
                path: 'category',
                select: { name: 1, _id: 1 },
                match: { isArchived: false }
            })
            .lean()

        if( (product?.isCompound === true) && ((product?.recipes??[]).length > 0) ) {
            product.recipes = this.formatRecipe(product.recipes)
            product.stock = this.calculateStockByRecipe(product.recipes)
        }
        return product
    }

    async one({ company_id, product_id }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        if( !this.isValidObjectId(product_id) ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')

        const product = await this.model_product.findOne({ _id: product_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: 'recipes.item_id',
                select: { name: 1, stock: 1 }
            })
            .populate({
                path: 'variant_recipes',
                select: { name: 1, _id: 1, items: 1, product: 1 },
                match: { isArchived: false },
            })
            .populate({
                path: 'category',
                select: { name: 1, _id: 1 },
                match: { isArchived: false }
            })
            .populate({
                path: 'packaging',
                select: { name: 1, value: 1, _id: 1 },
                match: { isArchived: false }
            })
            .lean()

        if( (product?.isCompound === true) && ((product?.recipes??[]).length > 0) ) {
            product.recipes = this.formatRecipe(product.recipes)
            product.stock = this.calculateStockByRecipe(product.recipes)
        }

        return product
    }

    async pos({ company_id, category_id, name }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        
        const filter_by_category = (this.isValidObjectId(category_id) === true) ? { category: category_id } : {}
        console.log("🚀 ~ file: FindProducts.js:86 ~ filter_by_category:", filter_by_category)
        const filter_by_name = (name) ? { name: { $regex: name, $options: 'i' } } : {}

        const products = await this.model_product.find({
                company: company_id,
                ...filter_by_name,
                ...filter_by_category,
                isArchived: false,

            })
            .sort({ createdAt: -1 })
            .select({ name: 1, stock: 1, skucode: 1, barcode: 1, cost: 1, prices: 1, isCompound: 1, images: 1, recipes: 1 })
            .populate({
                path: 'recipes.item_id',
                select: { name: 1, stock: 1 }
            })
            .populate({
                path: 'category',
                select: { name: 1, _id: 1 },
                match: { isArchived: false }
            })
            .populate({
                path: 'packaging',
                select: { name: 1, value: 1, _id: 1 },
                match: { isArchived: false }
            })
            .populate({
                path: 'variant_recipes',
                select: { name: 1, _id: 1, items: 1, product: 1 },
                match: { isArchived: false },
            })
            .lean()

        for( const index in products ){
            const product = products[index]
            if( (product?.isCompound === true) && ((product?.recipes??[]).length > 0) ) {
                product.recipes = this.formatRecipe(product.recipes)
                product.stock = this.calculateStockByRecipe(product.recipes)
                delete product.recipes
            }

            if( Array.isArray(product?.images) && product.images.length > 0 ){
                product.images = (product?.images[0] || null)
            }

            products[index] = product

        }

        return products
    }

    formatRecipe(recipes=[]){
        if( Array.isArray(recipes) && recipes.length >= 1 ){
            recipes.forEach((recipe) => {
                // Verificar que item_id existe y no es null antes de acceder a sus propiedades
                if (recipe.item_id && typeof recipe.item_id === 'object') {
                    recipe.name = recipe.item_id.name || 'Producto no encontrado'
                    recipe.stock = recipe.item_id.stock || 0
                    recipe.item_id = recipe.item_id._id
                } else {
                    // Si item_id es null o no es un objeto, asignar valores por defecto
                    recipe.name = 'Producto no encontrado'
                    recipe.stock = 0
                    // Mantener el item_id original (probablemente un ObjectId string)
                }
            })
        }
        return recipes
    }

    calculateStockByRecipe(recipes){
        let stock = 0
        if( Array.isArray(recipes) && recipes.length >= 1 ){
            const quantity = recipes.map(recipe => {
                // Verificar que stock y units existen y son números válidos
                const recipeStock = recipe.stock || 0;
                const recipeUnits = recipe.units || 1; // Evitar división por cero
                return Math.floor(recipeStock / recipeUnits);
            });
            stock = Math.min(...quantity);
        }
        return stock
    }

    #validateBoleanParam(value){
        return ["1", 1, "true", true].some((option) => (option === value))
    }

    #isCompound(compound){
        let query = {}
        if( compound !== undefined && compound !== null ){
            query.isCompound = this.#validateBoleanParam(compound)
            if( query.isCompound === true ) {
                query.$and = query.$and || [];
                query.$and.push({
                    $or: [
                        { recipes: { $exists: false } },
                        { $expr: { $gte: [{ $size: "$recipes" }, 1] } }
                    ]
                });
            }
        }
        return query
    }
}
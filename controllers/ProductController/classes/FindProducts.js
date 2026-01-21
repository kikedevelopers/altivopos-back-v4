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
        const select_default = { updatedAt: 0, company: 0 }
        const select = this.#QueryConstructor.selectField(select_fields, select_default)

        const products = await this.model_product.find(QUERY)
            .select(select)
            .populate({
                path: 'variant_recipes',
                select: { name: 1, _id: 1, items: 1, product: 1 },
                match: { isArchived: false },
            })
            .populate({
                path: 'provider',
                select: { name: 1, _id: 1 },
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

        if( Array.isArray(products) && products.length > 0 ){
            const recipeItemIds = new Set()
            for( const p of products ){
                if( p?.isCompound === true && Array.isArray(p?.recipes) && p.recipes.length > 0 ){
                    for( const r of p.recipes ){
                        if( r?.item_id ) recipeItemIds.add(String(r.item_id))
                    }
                }
            }

            if( recipeItemIds.size > 0 ){
                const simples = await this.model_product.find({
                    _id: { $in: [...recipeItemIds] },
                    company: company_id,
                }).select({ _id: 1, stock: 1, cost: 1 }).lean()

                const stockMap = new Map(simples.map(p => [String(p._id), Number(p.stock) || 0]))
                const costMap = new Map(simples.map(p => [String(p._id), Number(p.cost) || 0]))

                for( const p of products ){
                    if( p?.isCompound === true && Array.isArray(p?.recipes) && p.recipes.length > 0 ){
                        const quantity = p.recipes.map((r) => {
                            const recipeStock = stockMap.get(String(r.item_id)) || 0
                            const recipeUnits = (typeof r.units === 'number' && r.units > 0) ? r.units : 1
                            return recipeStock / recipeUnits
                        })
                        p.stock = (quantity.length > 0) ? Math.min(...quantity) : 0

                        // Costo dinámico: suma(units * cost_del_componente)
                        const computedCost = p.recipes.reduce((sum, r) => {
                            const units = (typeof r.units === 'number' && r.units > 0) ? r.units : 0
                            const c = costMap.get(String(r.item_id)) || 0
                            return sum + (units * c)
                        }, 0)
                        p.cost = Math.round((computedCost + Number.EPSILON) * 100) / 100
                    }
                }
            }
        }

        return products
    }

    async one({ company_id, product_id }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        if( !this.isValidObjectId(product_id) ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')

        const product = await this.model_product.findOne({ _id: product_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: 'recipes.item_id',
                select: { name: 1, stock: 1, cost: 1 }
            })
            .populate({
                path: 'provider',
                select: { name: 1, _id: 1 },
                match: { isArchived: false },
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
            const computedCost = (product.recipes || []).reduce((sum, r) => {
                const units = (Number(r?.units) > 0) ? Number(r.units) : 1
                const c = (typeof r?.item_id === 'object' && r?.item_id !== null)
                    ? (Number(r?.item_id?.cost) || 0)
                    : (Number(r?.cost) || 0)
                return sum + (units * c)
            }, 0)
            product.cost = Math.round((computedCost + Number.EPSILON) * 100) / 100
        }

        return product
    }

    async pos({ company_id, category_id, name }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        
        const filter_by_category = (this.isValidObjectId(category_id) === true) ? { category: category_id } : {}
        const filter_by_name = (name) ? { name: { $regex: name, $options: 'i' } } : {}
        const filter_by_show_in_pos = { $or: [{ show_in_pos: { $exists: false } }, { show_in_pos: true }] }

        const products = await this.model_product.find({
                company: company_id,
                ...filter_by_name,
                ...filter_by_category,
                isArchived: false,
                ...filter_by_show_in_pos,

            })
            .sort({ createdAt: -1 })
            .select({ name: 1, stock: 1, skucode: 1, barcode: 1, cost: 1, prices: 1, isCompound: 1, images: 1, recipes: 1 })
            .populate({
                path: 'recipes.item_id',
                select: { name: 1, stock: 1, cost: 1 }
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
                const computedCost = (product.recipes || []).reduce((sum, r) => {
                    const units = (Number(r?.units) > 0) ? Number(r.units) : 1
                    const hasPopulatedItem = (r?.item_id && typeof r.item_id === 'object' && Object.prototype.hasOwnProperty.call(r.item_id, 'cost'))
                    const c = hasPopulatedItem
                        ? (Number(r?.item_id?.cost) || 0)
                        : (Number(r?.cost) || 0)
                    return sum + (units * c)
                }, 0)
                product.cost = Math.round((computedCost + Number.EPSILON) * 100) / 100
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
                    const item = recipe.item_id
                    recipe.name = item.name || 'Producto no encontrado'
                    recipe.stock = item.stock || 0
                    recipe.cost = Number(item.cost) || 0
                    recipe.item_id = item._id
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
                return recipeStock / recipeUnits;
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
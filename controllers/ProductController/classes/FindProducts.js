module.exports = class FindProducts {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../classes/HttpError')
        this.model_product = require('../../../database/models/Product')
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
            .lean()

        if( (product?.isCompound === true) && ((product?.recipes??[]).length > 0) ) {
            product.recipes = this.formatRecipe(product.recipes)
            product.stock = this.calculateStockByRecipe(product.recipes)
        }

        return product
    }

    formatRecipe(recipes=[]){
        if( Array.isArray(recipes) && recipes.length >= 1 ){
            recipes.forEach((recipe) => {
                recipe.name = recipe.item_id.name
                recipe.stock = recipe.item_id.stock
                recipe.item_id = recipe.item_id._id
            })
        }
        return recipes
    }

    calculateStockByRecipe(recipes){
        let stock = 0
        if( Array.isArray(recipes) && recipes.length >= 1 ){
            const quantity = recipes.map(recipe => {
                return Math.floor(recipe.stock/recipe.units);
            });
            stock = Math.min(...quantity);
        }
        return stock
    }
}
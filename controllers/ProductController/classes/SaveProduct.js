module.exports = class SaveProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product')
    }

    async exec(payload={}){
        try {
            const { name, description, stock, min_stock, skucode, barcode, cost, prices, consecutive, recipes, isCompound, company_id } = (payload || {})
            const result = await this.model_product.create({
                name, consecutive, description, stock, min_stock, skucode, barcode, cost, prices, recipes, isCompound, company: company_id
            })
            return result
        } catch (error) {
            throw error
        }
    }
}
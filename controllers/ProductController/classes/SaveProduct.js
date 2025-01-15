module.exports = class SaveProduct {
    constructor(){
        this.model_product = require('../../../database/models/Product')
    }

    async exec(payload={}){
        try {
            const { name, description, stock, min_stock, skucode, barcode, cost, prices, isCompound, company_id } = (payload || {})
            const result = await this.model_product.create({
                name, description, stock, min_stock, skucode, barcode, cost, prices, isCompound, company: company_id
            })
            return result
        } catch (error) {
            throw error
        }
    }
}
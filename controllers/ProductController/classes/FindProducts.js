module.exports = class FindProducts {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.HttpError = require('../../../classes/HttpError')
        this.model_product = require('../../../database/models/Product')
    }

    one({ company_id, product_id }){
        if( !this.isValidObjectId(company_id) ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        if( !this.isValidObjectId(product_id) ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')
        const product = this.model_product.findOne({ _id: product_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .lean()
        return product
    }
}
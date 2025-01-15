
module.exports = class Product {
    constructor(){
        const ValidateProduct = require('./ValidateProduct')
        this.validate = (payload) => new ValidateProduct().validateSchema(payload)
    }

    async save(payload){
        try {
            const SaveProduct = require("./SaveProduct")
            const saveProduct = new SaveProduct()
            
            const obj_product = this.validate(payload)
            const resp = await saveProduct.exec(obj_product)
            
            return resp
        } catch (error) {
            throw error
        }
    }
}
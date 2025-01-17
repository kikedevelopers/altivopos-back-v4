
module.exports = class Product {
    constructor(){
        const ValidateProduct = require('./ValidateProduct')
        this.validate = (payload) => new ValidateProduct().validateSchema(payload)
    }

    async save(payload){
        try {
            //Asignar consecutivo
            const Consecutive = require("../../../classes/Consecutive")
            const consecutiveInstance = new Consecutive({ mongoose_model: require("../../../database/models/Product") })
            const consecutive = await consecutiveInstance.assign(payload.company_id)
            payload.consecutive = consecutive

            // Validar
            const obj_product = this.validate(payload)

            // Guardar
            const SaveProduct = require("./SaveProduct")
            const saveProduct = new SaveProduct()
            const resp = await saveProduct.exec(obj_product)

            return resp
        } catch (error) {
            throw error
        }
    }
    
    async bulkUpload(payload){
        const BulkProducts = require("./BulkProducts")
        const bulkProducts = new BulkProducts()
        const resp = await bulkProducts.exec(payload)
        return resp
    }

    async getOne(payload){
        try {
            const FindProducts = require("./FindProducts")
            const findProducts = new FindProducts()
            const resp = await findProducts.one(payload)
            return resp
        } catch (error) {
            throw error
        }
    }


}
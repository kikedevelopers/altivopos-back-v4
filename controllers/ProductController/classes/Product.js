
module.exports = class Product {
    constructor(){
        const ValidateProduct = require('./ValidateProduct')
        this.validate = (payload, schema_config) => new ValidateProduct().validateSchema(payload, schema_config);
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
    }

    async save(payload){
        try {
            let resp = null
            const { product_id, company_id } = (payload || {})
            if( this.isValidObjectId(company_id) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            if( Boolean(product_id) === false ){
                resp = await this.create(payload)
            }else{
                if( this.isValidObjectId(product_id) === false ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')
                resp = await this.update(payload)
            }

            if( resp === null ) throw new this.HttpError('No se pudo guardar el producto.', 400, 'UNFINISHED_OPERATION')

            return resp
        } catch (error) {
            throw error
        }
    }
    
    async create(payload){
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

    async update(payload){
        try {
            // Validar
            const obj_product = this.validate(payload, {
                omit: { consecutive: true }
            })
            // Guardar
            const UpdateProduct = require("./UpdateProduct")
            const updateProduct = new UpdateProduct()
            const resp = await updateProduct.exec({...obj_product, product_id: payload.product_id})

            return resp
        } catch (error) {
            throw error
        }
    }
    
    async bulkUpload(payload){
        try {
            //Asignar consecutivo
            //const Consecutive = require("../../../classes/Consecutive")
            //const consecutiveInstance = new Consecutive({ mongoose_model: require("../../../database/models/Product") })
            //const consecutive = await consecutiveInstance.assign(payload.company_id)
            //payload.consecutive = consecutive
            
            const BulkProducts = require("./BulkProducts")
            const bulkProducts = new BulkProducts()
            const resp = await bulkProducts.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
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
    
    async getAll(payload){
        try {
            const FindProducts = require("./FindProducts")
            const findProducts = new FindProducts()
            const resp = await findProducts.all(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async pos(payload){
        try {
            const FindProducts = require("./FindProducts")
            const findProducts = new FindProducts()
            const resp = await findProducts.pos(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async togglePosVisibility({ company_id, product_id }){
        try {
            if( this.isValidObjectId(company_id) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            if( this.isValidObjectId(product_id) === false ) throw new this.HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')

            const model_product = require('../../../database/models/Product')
            const Redis = require('../../../classes/Redis')

            const current = await model_product.findOne({ _id: product_id, company: company_id }).select({ show_in_pos: 1 }).lean()
            if( !current ) throw new this.HttpError('El producto no existe.', 404, 'NOT_FOUND')

            const nextValue = (current?.show_in_pos === false) ? true : false

            const updated = await model_product.findOneAndUpdate(
                { _id: product_id, company: company_id },
                { $set: { show_in_pos: nextValue } },
                { new: true }
            ).select({ _id: 1, show_in_pos: 1 }).lean()

            try {
                const cacheKey = `${company_id}:pos_products`
                await Redis.delete(cacheKey)
            } catch (_) {}

            return updated
        } catch (error) {
            throw error
        }
    }

}
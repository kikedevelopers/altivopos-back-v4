const HttpError = require('../../../classes/HttpError')
module.exports = class ArchiveProduct {
    constructor() {
            this.product_model = require('../../../database/models/Product');
            this.mongoose_types = require('mongoose').Types;
            this.product = null
        }
    
        async exec({ product_id, company_id }) {
            console.log("🚀 ~ file: ArchiveProduct.js:10 ~ company_id:", company_id)
            console.log("🚀 ~ file: ArchiveProduct.js:10 ~ product_id:", product_id)
            try {
                if( this.mongoose_types.ObjectId.isValid(product_id) === false ) throw new HttpError('El identificador del producto no es valido.', 400, 'INVALID_ID')
                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
                const product = await this.product_model.findOne({ _id: product_id, company: company_id })
    
                if(  !product ) throw new HttpError('El producto no se encuentra registrado.', 404, 'NOT_FOUND')
    
                const { isArchived } = product
    
                if( isArchived === true ) {
                    await this.toRecover({ product_id, company_id })
                }else{
                    await this.toArchive({ product_id, company_id })
                }
                return this.product
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ product_id, company_id }) {
            try {
                this.product = await this.product_model.findOneAndUpdate({
                    _id: product_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: true
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
            } catch (error) {
                throw error
            }
        }
    
        async toRecover({ product_id, company_id }) {
            try {
                this.product = await this.product_model.findOneAndUpdate({
                    _id: product_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: false
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
            } catch (error) {
                throw error
            }
        }
    
        selectFields = { updatedAt: 0, company: 0 }
    }

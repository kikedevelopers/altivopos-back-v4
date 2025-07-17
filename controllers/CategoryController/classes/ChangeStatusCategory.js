const HttpError = require('../../../classes/HttpError')
module.exports = class ChangeStatusCategory {
    constructor() {
            this.category_model = require('../../../database/models/Category');
            this.mongoose_types = require('mongoose').Types;
            const FindCategory = require('./FindCategory');
            this.GetCategory = new FindCategory({
                category_model: this.category_model
            });
            this.category = null
        }
    
        async exec({ category_id, company_id }) {
            try {
                if( this.mongoose_types.ObjectId.isValid(category_id) === false ) throw new HttpError('El identificador de la categoría no es valido.', 400, 'INVALID_ID')
                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
                const category = await this.GetCategory.one({ category_id, company_id })
    
                if(  !category ) throw new HttpError('La categoría no se encuentra registrada.', 404, 'NOT_FOUND')
    
                const { isArchived } = category
    
                if( isArchived === true ) {
                    await this.toRecover({ category_id, company_id })
                }else{
                    await this.toArchive({ category_id, company_id })
                }
                return this.category
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ category_id, company_id }) {
            try {
                this.category = await this.category_model.findOneAndUpdate({
                    _id: category_id,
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
    
        async toRecover({ category_id, company_id }) {
            try {
                this.category = await this.category_model.findOneAndUpdate({
                    _id: category_id,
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

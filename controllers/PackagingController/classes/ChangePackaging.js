const HttpError = require('../../../classes/HttpError')
module.exports = class ChangePackaging {
    constructor() {
            this.packaging_model = require('../../../database/models/Packaging');
            this.mongoose_types = require('mongoose').Types;
            this.GetPackaging = new (require('./GetPackaging'))()
            this.packaging = null
        }
    
        async exec({ packaging_id, company_id }) {
            try {
                if( this.mongoose_types.ObjectId.isValid(packaging_id) === false ) throw new HttpError('El identificador del embalaje no es valido.', 400, 'INVALID_ID')

                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
         
    
                const packaging = await this.GetPackaging.one({ packaging_id, company_id })
    
                if(  !packaging ) throw new HttpError('El embalaje no se encuentra registrado.', 404, 'NOT_FOUND')
    
                const { isArchived } = packaging
    
                if( isArchived === true ) {
                    await this.toRecover({ packaging_id, company_id })
                }else{
                    await this.toArchive({ packaging_id, company_id })
                }
                return this.packaging
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ packaging_id, company_id }) {
            try {
                this.packaging = await this.packaging_model.findOneAndUpdate({
                    _id: packaging_id,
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
    
        async toRecover({ packaging_id, company_id }) {
            try {
                this.packaging = await this.packaging_model.findOneAndUpdate({
                    _id: packaging_id,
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

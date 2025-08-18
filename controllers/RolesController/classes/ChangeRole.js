const HttpError = require('../../../classes/HttpError')
module.exports = class ChangeRole {
    constructor() {
            this.role_model = require('../../../database/models/Roles');
            this.mongoose_types = require('mongoose').Types;
            this.GetRole = new (require('./GetRoles'))()
            this.role = null
            this.RoleCache = require('../../../utils/RoleCache')
        }
    
        async exec({ role_id, company_id }) {
            try {
                if( this.mongoose_types.ObjectId.isValid(role_id) === false ) throw new HttpError('El identificador del rol no es valido.', 400, 'INVALID_ID')
                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
                const role = await this.GetRole.one({ role_id, company_id })
    
                if(  !role ) throw new HttpError('El rol no se encuentra registrado.', 404, 'NOT_FOUND')
    
                const { isArchived } = role
    
                if( isArchived === true ) {
                    await this.toRecover({ role_id, company_id })
                }else{
                    await this.toArchive({ role_id, company_id })
                }
                return this.role
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ role_id, company_id }) {
            try {
                this.role = await this.role_model.findOneAndUpdate({
                    _id: role_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: true
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
                this.RoleCache.invalidate(role_id)
                this.RoleCache.invalidateByCompany(company_id)
            } catch (error) {
                throw error
            }
        }
    
        async toRecover({ role_id, company_id }) {
            try {
                this.role = await this.role_model.findOneAndUpdate({
                    _id: role_id,
                    company: company_id
                }, {
                    $set: {
                        isArchived: false
                    }
                }, { new: true })
                .select(this.selectFields)
                .lean()
                this.RoleCache.invalidate(role_id)
                this.RoleCache.invalidateByCompany(company_id)
            } catch (error) {
                throw error
            }
        }
    
        selectFields = { updatedAt: 0, company: 0 }
    }

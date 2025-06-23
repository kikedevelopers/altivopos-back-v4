const HttpError = require('../../../classes/HttpError')
module.exports = class GetRoles {
    constructor(){
        this.role_model = require('../../../database/models/Roles');
        this.mongoose_types = require('mongoose').Types;
    }

    async all({ company_id, archived=0 }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
    
            const roles = await this.role_model.find({
                company: company_id,
                isArchived: archived === 0 ? false : true
            })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

            return roles
        } catch (error) {
            throw error
        }
    }

    async one({ company_id, role_id, isArchived }){
        try {
            if( this.mongoose_types.ObjectId.isValid(role_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            
            const role = await this.role_model.findOne({
                _id: role_id,
                company: company_id,
                ...this.isArchived(isArchived),
            })
            .select({ updatedAt: 0, company: 0 })
            .lean()

            return role
        } catch (error) {
            throw error
        }
    }

    async pos({ company_id }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')

            const roles = await this.role_model.find({
                company: company_id,
                isArchived: false,
            })
            .select({ name: 1, company: 1, internalName: 1, createdAt: 1 })
            .sort({ createdAt: -1 })
            .lean()

            return roles
        } catch (error) {
            throw error
        }
    }

    isArchived(value){
        if( (value === "0") || (value === 0) ) return {isArchived: false}
        if( (value === "1") || (value === 1) ) return {isArchived: true}
        return {}
    }
}
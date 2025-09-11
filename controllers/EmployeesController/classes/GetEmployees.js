const HttpError = require('../../../classes/HttpError')

module.exports = class GetEmployees {
    constructor(){
        this.employee_model = require('../../../database/models/Employees');
        this.mongoose_types = require('mongoose').Types;
    }

    async all({ company_id, archived=0 }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
    
            const employees = await this.employee_model.find({
                company: company_id,
                ...this.isArchived(archived)
            })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: 'roles',
                select: { name: 1, _id: 1 }
            })
            .sort({ createdAt: -1 })
            .lean()

            return employees
        } catch (error) {
            throw error
        }
    }

    async one({ company_id, employee_id, isArchived }){
        try {
            if( this.mongoose_types.ObjectId.isValid(employee_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const employee = await this.employee_model.findOne({
                _id: employee_id,
                company: company_id,
                ...this.isArchived(isArchived),
            })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: 'roles',
                select: { name: 1, _id: 1 }
            })
            .lean()

            return employee
        } catch (error) {
            throw error
        }
    }

    async pos({ company_id }){
        try {
            if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del cliente no es valido.', 400, 'INVALID_ID')

            const employees = await this.employee_model.find({
                company: company_id,
                isArchived: false,
            })
            .select({ name: 1, company: 1, last_name: 1, email: 1, number_phone: 1, type_user: 1 })
            .populate({
                path: 'roles',
                select: { name: 1, _id: 1 }
            })
            .sort({ createdAt: -1 })
            .lean()

            return employees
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
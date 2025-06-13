const HttpError = require('../../../classes/HttpError')
module.exports = class ChangeEmployees {
    constructor() {
            this.employee_model = require('../../../database/models/Employees');
            this.mongoose_types = require('mongoose').Types;
            this.GetEmployee = new (require('./GetEmployees'))()
            this.employee = null
        }
    
        async exec({ employee_id, company_id }) {
            try {
                if( this.mongoose_types.ObjectId.isValid(employee_id) === false ) throw new HttpError('El identificador del empleado no es valido.', 400, 'INVALID_ID')
                if( this.mongoose_types.ObjectId.isValid(company_id) === false ) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
    
                const employee = await this.GetEmployee.one({ employee_id, company_id })
    
                if(  !employee ) throw new HttpError('El empleado no se encuentra registrado.', 404, 'NOT_FOUND')
    
                const { isArchived } = employee
    
                if( isArchived === true ) {
                    await this.toRecover({ employee_id, company_id })
                }else{
                    await this.toArchive({ employee_id, company_id })
                }
                return this.employee
            } catch (error) {
                throw error
            }
        }
        
        async toArchive({ employee_id, company_id }) {
            try {
                this.employee = await this.employee_model.findOneAndUpdate({
                    _id: employee_id,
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
    
        async toRecover({ employee_id, company_id }) {
            try {
                this.employee = await this.employee_model.findOneAndUpdate({
                    _id: employee_id,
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

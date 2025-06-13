const HttpError = require('../../../classes/HttpError')


module.exports = class SaveEmployees {
    constructor() {
        this.employee_model = require('../../../database/models/Employees')
        this.validation = new (require('./ValidationEmployees'))()
    }

    async exec(payload) {

        try {
            const { employee_id, user, company_id, ...employee_data } = payload

            const metadataIsValid = this.validation.validateMetadata({
                employee_id: employee_id?.toString(),
                user: {
                    _id: user?._id?.toString(),
                    full_name: user?.full_name,
                },
                company: company_id?.toString()
            })
            if (!metadataIsValid) throw new HttpError('Los datos de la metadata no son validos.', 400, 'METADATA_VALIDATION_ERROR')

            const { success, error, data } = this.validation.validateSchema(employee_data)
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')

              // Set default values for required fields
              const employeeData = {
                ...data,
                company: company_id,
            };


            if (Boolean(employee_id) === false) {
                this.employee = await this.employee_model.create({ ...employeeData })
            } else {
                this.employee = await this.employee_model.updateOne({ _id: employee_id }, { $set: { ...employeeData } })
            }

            return this.employee
        } catch (error) {
            throw error
        }
    }
}
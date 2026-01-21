const HttpError = require('../../../classes/HttpError')
const Password = require('../../../utils/Password')

module.exports = class SaveEmployees {
    constructor() {
        this.employee_model = require('../../../database/models/Employees')
        this.roles_model = require('../../../database/models/Roles')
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

            const validationResult = this.validation.validateSchema({
                ...employee_data,
                employee_id: employee_id?.toString(),
            })
            if (!validationResult.success) throw new HttpError('Error de validación', 400, 'VALIDATION_ERROR')
            
            const data = validationResult.data

            // Verificar que el rol existe
            const roleExists = await this.roles_model.exists({ _id: data.roles })
            if (!roleExists) {
                throw new HttpError('El rol especificado no existe.', 400, 'ROLE_NOT_FOUND')
            }

            // Preparar los datos del empleado
            let employeeData = {
                ...data,
                company: company_id,
            };

            // employee_id no es un campo persistente del documento
            delete employeeData.employee_id
            
            // Si allow_login es true y hay contraseña, hash la contraseña
            if (employeeData.allow_login && employeeData.password) {
                employeeData.password = await Password.encrypt(employeeData.password)
            } else if (!employeeData.allow_login) {
                // Si no se permite login, eliminar la contraseña
                delete employeeData.password
            }

            if (Boolean(employee_id) === false) {
                this.employee = await this.employee_model.create({ ...employeeData })
            } else {
                // Si estamos actualizando y no hay contraseña nueva, no actualizar ese campo
                if (!data.password) {
                    delete employeeData.password
                }
                this.employee = await this.employee_model.updateOne({ _id: employee_id }, { $set: { ...employeeData } })
            }

            return this.employee
        } catch (error) {
            throw error
        }
    }
}
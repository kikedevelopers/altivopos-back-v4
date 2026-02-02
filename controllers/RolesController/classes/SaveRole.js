const HttpError = require('../../../classes/HttpError')


module.exports = class SaveRole {
    constructor() {
        this.role_model = require('../../../database/models/Roles')
        this.validation = new (require('./ValidationRoles'))()
        this.RoleCache = require('../../../utils/RoleCache')
    }

    async exec(payload) {

        try {
            const { role_id, user, company_id, ...role_data } = payload

            const metadataIsValid = this.validation.validateMetadata({
                role_id: role_id?.toString(),
                user: {
                    _id: user?._id?.toString(),
                    full_name: user?.full_name,
                },
                company: company_id
            })
            if (!metadataIsValid) throw new HttpError('Los datos de la metadata no son validos.', 400, 'METADATA_VALIDATION_ERROR')

            const { success, error, data } = this.validation.validateSchema(role_data)
            if (!success) throw new HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')

              // Set default values for required fields
              const roleData = {
                ...data,
                company: company_id,
            };


            if (Boolean(role_id) === false) {
                this.role = await this.role_model.create({ ...roleData })
                // Invalidar caché al crear (por si acaso)
                this.RoleCache.invalidateByCompany(company_id)
            } else {
                this.role = await this.role_model.findOneAndUpdate(
                    { _id: role_id }, 
                    { $set: { ...roleData } },
                    { new: true }
                )
                // Invalidar caché al actualizar
                this.RoleCache.invalidate(role_id)
                this.RoleCache.invalidateByCompany(company_id)
            }

            return this.role
        } catch (error) {
            throw error
        }
    }
}
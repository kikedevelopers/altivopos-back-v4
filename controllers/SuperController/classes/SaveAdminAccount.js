module.exports = class SaveAdminAccount {
    constructor(){}

    #zod = require('zod')
    #Password = require('../../../utils/Password')
    #HttpError = require('../../../classes/HttpError')
    #mongoose = require('mongoose')
    #session = null
    #User = require('../../../database/models/Users')
    #Company = require('../../../database/models/Company')
    #CompanyConfig = require('../../../database/models/CompanyConfig')
    #TypePointOfSales = require('../../../database/models/TypePointOfSales')

    async exec(payload){
        try {
            const data = await this.#validateData(payload)
            await this.#validateDuplicateAdmin(data.admin_user.email)

            this.#session = await this.#mongoose.startSession()
            this.#session.startTransaction()

            const admin_account = await this.#saveAdminAccount(data)
            const company = await this.#saveCompany(data)
            await this.#completeAdminAccount(company._id, admin_account._id)

            await this.#session.commitTransaction()
            return true
        } catch (error) {
            await this.#session.abortTransaction()
            throw error
        }finally{
            await this.#session.endSession()
        }
    }

    async #saveAdminAccount(data){
        try {
            let user = await this.#User.create([data.admin_user], { session: this.#session })
            user = user[0]
            if( !user ) throw new this.#HttpError('Error al crear el administrador', 500, 'SAVE_ADMIN_ERROR')
            return user
        } catch (error) {
            throw error
        }
    }

    async #saveCompany(data){
        try {
            let company = await this.#Company.create([data.company], { session: this.#session })
            company = company[0]
            if( !company ) throw new this.#HttpError('Error al crear la empresa', 500, 'SAVE_COMPANY_ERROR')
            return company
        } catch (error) {
            throw error
        }
    }

    async #completeAdminAccount(company_id, admin_id){
        try {
            const admin_account = await this.#User.findOne({ _id: admin_id }).session(this.#session)
            admin_account.company = company_id
            await admin_account.save()

            const point_of_sale = await this.#TypePointOfSales.findOne({ value: 'retail1' }).session(this.#session)
            if( !point_of_sale ) throw new this.#HttpError('Error al registrar el punto de venta', 500, 'SAVE_POINT_OF_SALE_ERROR')

            const company_config = await this.#CompanyConfig.create([{
                company: company_id,
                pos: point_of_sale._id,
                is_electronic_billing_active: false
            }], { session: this.#session })
            if( !company_config ) throw new this.#HttpError('Error al crear la configuración de la empresa', 500, 'SAVE_COMPANY_CONFIG_ERROR')

            return admin_account
        } catch (error) {
            throw error
        }
    }

    async #validateData(payload){

        const schema = this.#zod.object({
            admin_name: this.#zod
                .string({ required_error: 'El nombre del administrador es requerido' })
                .trim()
                .min(1, { message: 'El nombre del administrador es requerido' }),
            admin_last_name: this.#zod
                .string()
                .optional(),
            admin_email: this.#zod
                .string({ required_error: 'El correo del administrador es requerido' })
                .trim()
                .email({ message: 'El correo del administrador es invalido' }),
            admin_password: this.#zod
                .string({ required_error: 'La contraseña del administrador es requerida' })
                .trim()
                .min(8, { message: 'La contraseña del administrador debe tener al menos 8 caracteres' }),
            company_name: this.#zod
                .string({ required_error: 'El nombre de la empresa es requerido' })
                .trim()
                .min(1, { message: 'El nombre de la empresa es requerido' }),
        })
        .transform(async (data) => {
            const password = await this.#Password.encrypt(data["admin_password"])
            return {
                admin_user: {
                    name: data["admin_name"],
                    last_name: data["admin_last_name"],
                    email: data["admin_email"],
                    password: password,
                    user_type: 'admin',
                },
                company: {
                    name: data.company_name,
                }
            }
        })

        const result = await schema.safeParseAsync(payload)
        const { success, error, data } = result
        if( (success === false) ) throw new this.#HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
        return data

    }

    async #validateDuplicateAdmin({ email }){
        try {
            const user = await this.#User.findOne({
                email,
                user_type: 'admin'
            })
            .session(this.#session)
            .lean()
            if( user ) throw new this.#HttpError('El correo del administrador ya existe', 400, 'DUPLICATE_ADMIN')
            return true
        } catch (error) {
            throw error
        }
    }
}

module.exports = class FindUser {
    constructor({ company_id, user_id }) {
        this.model_user = require('../../../database/models/Users');
        this.HttpError = require('../../../classes/HttpError');
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.company_id = company_id;
        this.user_id = user_id;
    }

    async getPosUser (payload) {
        try {
            const { company_id, user_id } = (payload || {})
            const company_oid = this.#company_oid(company_id)
            const user_oid = this.#user_oid(user_id)

            const user = await this.model_user.findOne({ _id: user_oid, company: company_oid })
                .select({ name: 1, last_name: 1, user_type: 1, balance: 1 })
                .lean()

            if( this.isValidObjectId(user?._id) === false ) throw new this.HttpError('No se encontró el usuario.', 400, 'INVALID_ID')

            user.name = `${user?.name} ${user?.last_name}`.trim()
            delete user.last_name

            return user
        } catch (error) {
            throw error
        }
    }

    async getCompanyUsers(payload){
        try {
            const { company_id } = (payload || {})
            const company_oid = this.#company_oid(company_id)

            const users = await this.model_user.find({
                company: company_oid,
                user_type: { $in: ['admin', 'user'] },
            })
            .select({ name: 1, last_name: 1, user_type: 1, email: 1, phone_number: 1, balance: 1, createdAt: 1 })
            .sort({ createdAt: -1 })
            .lean()

            return users.map(u => ({
                ...u,
                full_name: `${u?.name || ''} ${u?.last_name || ''}`.trim(),
            }))
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id){
        const company_oid = this.company_id || company_id
        if( this.isValidObjectId(company_oid) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }
    #user_oid(user_id){
        const user_oid = this.user_id || user_id
        if( this.isValidObjectId(user_oid) === false ) throw new this.HttpError('El identificador del usuario no es valido.', 400, 'INVALID_ID')
        return user_oid
    }
}
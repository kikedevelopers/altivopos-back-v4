module.exports = class FindBranch {
    constructor({ branch_model, company_id, branch_id }) {
        this.branch_model = branch_model
        this.company_id = company_id
        this.branch_id = branch_id
    }

    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../classes/HttpError')

    async all({ company_id }) {
        try {
            const company_oid = this.#company_oid(company_id)

            const branches = await this.branch_model.find({
                company: company_oid,
                isArchived: false,
            })
                .select({ updatedAt: 0, company: 0 })
                .sort({ createdAt: -1 })
                .lean()

            return branches
        } catch (error) {
            throw error
        }
    }

    async allBranchesByCompany({ company_id }) {
        try {
            const company_oid = this.#company_oid(company_id)

            const branches = await this.branch_model.find({
                company: company_oid,
            })
                .select({ updatedAt: 0, company: 0 })
                .sort({ createdAt: -1 })
                .lean()

            return branches
        } catch (error) {
            throw error
        }
    }

    async one({ branch_id, company_id }) {
        try {
            const company_oid = this.#company_oid(company_id)
            const branch_oid = this.#branch_oid(branch_id)

            const branch = await this.branch_model.findOne({
                _id: branch_oid,
                company: company_oid,
            })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return branch
        } catch (error) {
            throw error
        }
    }

    #branch_oid(branch_id) {
        const oid = this.branch_id || branch_id
        if (this.#isValidObjectId(oid) === false) throw new this.#HttpError('El identificador de la sucursal no es valido.', 400, 'INVALID_ID')
        return oid
    }

    #company_oid(company_id) {
        const oid = this.company_id || company_id
        if (this.#isValidObjectId(oid) === false) throw new this.#HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return oid
    }
}

const HttpError = require('../../../classes/HttpError')

module.exports = class ChangeStatusBranch {
    constructor() {
        this.branch_model = require('../../../database/models/Branch')
        this.mongoose_types = require('mongoose').Types
        const FindBranch = require('./FindBranch')
        this.GetBranch = new FindBranch({
            branch_model: this.branch_model
        })
        this.branch = null
    }

    async exec({ branch_id, company_id }) {
        try {
            if (this.mongoose_types.ObjectId.isValid(branch_id) === false) throw new HttpError('El identificador de la sucursal no es valido.', 400, 'INVALID_ID')
            if (this.mongoose_types.ObjectId.isValid(company_id) === false) throw new HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')

            const branch = await this.GetBranch.one({ branch_id, company_id })

            if (!branch) throw new HttpError('La sucursal no se encuentra registrada.', 404, 'NOT_FOUND')

            const { isArchived } = branch

            if (isArchived === true) {
                await this.toRecover({ branch_id, company_id })
            } else {
                await this.toArchive({ branch_id, company_id })
            }

            return this.branch
        } catch (error) {
            throw error
        }
    }

    async toArchive({ branch_id, company_id }) {
        try {
            this.branch = await this.branch_model.findOneAndUpdate({
                _id: branch_id,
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

    async toRecover({ branch_id, company_id }) {
        try {
            this.branch = await this.branch_model.findOneAndUpdate({
                _id: branch_id,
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

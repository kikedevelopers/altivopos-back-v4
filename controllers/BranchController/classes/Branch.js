module.exports = class Branch {
    constructor() {
        this.branch_model = require('../../../database/models/Branch')
    }

    async create(payload) {
        const session = await require('mongoose').startSession()
        const SaveBranch = require('./SaveBranch')

        const saveBranch = new SaveBranch({
            branch_model: this.branch_model,
            session,
        })

        return await saveBranch.exec(payload)
    }

    async update(payload) {
        const session = await require('mongoose').startSession()
        const UpdateBranch = require('./UpdateBranch')

        const updateBranch = new UpdateBranch({
            branch_model: this.branch_model,
            session,
        })

        return await updateBranch.exec(payload)
    }

    async getAll(payload) {
        const FindBranch = require('./FindBranch')

        const findBranch = new FindBranch({
            branch_model: this.branch_model,
        })

        return await findBranch.all(payload)
    }

    async getAllBranchesByCompany(payload) {
        const FindBranch = require('./FindBranch')

        const findBranch = new FindBranch({
            branch_model: this.branch_model,
        })

        return await findBranch.allBranchesByCompany(payload)
    }

    async getOne(payload) {
        const FindBranch = require('./FindBranch')

        const findBranch = new FindBranch({
            branch_model: this.branch_model,
        })

        return await findBranch.one(payload)
    }

    async changeStatus(payload) {
        const ChangeStatusBranch = require('./ChangeStatusBranch')

        const changeStatusBranch = new ChangeStatusBranch()

        return await changeStatusBranch.exec(payload)
    }
}

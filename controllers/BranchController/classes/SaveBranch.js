const MongoSession = require('../../../classes/MongoSession')

module.exports = class SaveBranch {
    constructor({ session, branch_model }) {
        this.branch_model = branch_model
        this.session = session
    }

    #result = null
    #HttpError = require('../../../classes/HttpError')

    async exec(payload) {
        const transaction = new MongoSession(this.session)
        await transaction.startTransaction()
        try {
            const ValidateBranch = require('./ValidateBranch')
            const branch = ValidateBranch.exec(payload)
            await this.#save(branch)

            await transaction.commitTransaction()
            return this.#result
        } catch (error) {
            await transaction.abortTransaction()
            throw error
        } finally {
            await transaction.endSession()
        }
    }

    async #save(payload) {
        const exist = await this.branch_model.countDocuments({
            name: { $regex: `^${payload.name}$`, $options: 'i' },
            company: payload.company,
        })

        if ((exist >= 1)) throw new this.#HttpError(`Ya existe una sucursal llamada ${payload.name}`, 400, 'DUPLICATE_RECORD')

        const new_branch = await this.branch_model.create([payload], { session: this.session })
        const branch = new_branch[0]
        if (branch) {
            this.#result = branch
        } else {
            throw new this.#HttpError('No se pudo crear la sucursal.', 500)
        }
    }
}

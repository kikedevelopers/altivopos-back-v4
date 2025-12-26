const MongoSession = require('../../../classes/MongoSession')

module.exports = class UpdateBranch {
    constructor({ session, branch_model }) {
        this.branch_model = branch_model
        this.session = session
    }

    #result = null
    #HttpError = require('../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId

    async exec(payload) {
        const transaction = new MongoSession(this.session)
        await transaction.startTransaction()
        try {
            const { z } = require('zod')
            const ValidateBranch = require('./ValidateBranch')

            const branch = ValidateBranch.exec(payload, {
                extend: {
                    branch_id: z.any().refine((val) => (this.#isValidObjectId(val) === true), { message: 'El identificador de la sucursal no es valido.' })
                }
            })

            await this.#update(branch)

            await transaction.commitTransaction()
            return this.#result
        } catch (error) {
            await transaction.abortTransaction()
            throw error
        } finally {
            await transaction.endSession()
        }
    }

    async #update(payload) {
        const { company, created_by, branch_id, ...data } = (payload || {})

        const exist = await this.branch_model.countDocuments({
            name: { $regex: `^${data.name}$`, $options: 'i' },
            company,
            _id: { $ne: branch_id }
        })

        if ((exist >= 1)) throw new this.#HttpError(`Ya existe una sucursal llamada ${data.name}`, 400, 'DUPLICATE_RECORD')

        const branch = await this.branch_model.findOneAndUpdate(
            { _id: branch_id, company },
            { $set: { ...data } },
            { new: true }
        )
            .session(this.session)
            .lean()

        if (branch) {
            this.#result = branch
        } else {
            throw new this.#HttpError('No se pudo actualizar la sucursal.', 500)
        }
    }
}

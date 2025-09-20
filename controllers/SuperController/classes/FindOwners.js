module.exports = class FindOwners {
    constructor() {
        this.model_user = require('../../../database/models/Users')
    }

    async one() {
        return []
    }
    async all() {
        try {
            const users = await this.model_user.find({})
                .populate({
                    path: 'company',
                    select: { name: 1, isArchived: 1 }
                })
                .select({ updatedAt: 0, password: 0 })
                .lean()

            const owners = users.filter(user => user.company?.isArchived !== true && user.user_type === 'admin')
            return owners
        } catch (error) {
            throw error
        }
    }
}
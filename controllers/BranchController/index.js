const Branch = require('./classes/Branch')

module.exports = {
    SaveBranch: async (payload) => {
        try {
            if ((Boolean(payload?.branch_id) === true)) return await new Branch().update(payload)
            return await new Branch().create(payload)
        } catch (error) {
            throw error
        }
    },
    GetBranches: async (payload) => {
        try {
            return await new Branch().getAll(payload)
        } catch (error) {
            throw error
        }
    },
    GetBranchesByCompany: async (payload) => {
        try {
            return await new Branch().getAllBranchesByCompany(payload)
        } catch (error) {
            throw error
        }
    },
    GetBranch: async (payload) => {
        try {
            return await new Branch().getOne(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeStatusBranch: async (payload) => {
        try {
            return await new Branch().changeStatus(payload)
        } catch (error) {
            throw error
        }
    },
}

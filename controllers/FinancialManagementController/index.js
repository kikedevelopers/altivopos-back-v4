const FinancialManagement = require('./classes/FinancialManagement')

module.exports = {
    SavePocket: async (payload) => {
        try {
            const resp = await FinancialManagement.SavePocket(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    FindOnePocket: async (payload) => {
        try {
            const resp = await FinancialManagement.findOnePocket(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    SaveBank: async (payload) => {
        try {
            const resp = await FinancialManagement.SaveBank(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    FindOneBank: async (payload) => {
        try {
            const resp = await FinancialManagement.findOneBank(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    FindAllBanks: async (payload) => {
        try {
            const resp = await FinancialManagement.findBanks(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    RegisterMovement: async (payload) => {
        try {
            const resp = await FinancialManagement.newMovement(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    RegisterEmployeeBoxMovement: async (payload) => {
        try {
            const resp = await FinancialManagement.registerEmployeeBoxMovement(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
}
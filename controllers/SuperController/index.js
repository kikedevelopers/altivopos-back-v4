const Super = require("./classes/Super")

module.exports = {
    GetBusinessOwners: async (payload) => {
        try {
            return await Super.getAllOwners(payload)
        } catch (error) {
            throw error
        }
    },
    GetPointOfSaleTypes: async (payload) => {
        try {
            return await Super.getAllTypePointOfSales(payload)
        } catch (error) {
            throw error
        }
    },
    GetConfigCompany: async (payload) => {
        try {
            return await Super.getConfigCompany(payload)
        } catch (error) {
            throw error
        }
    },
    UpdateCompanyPointOfSaleType: async ({io, user, ...payload}) => {
        try {
            const resp = await Super.updateTypePointOfSaleCompany({ ...payload, user })
            return resp
        } catch (error) {
            throw error
        }
    },
    toggleElectronicBillingMode: async (payload) => {
        try {
            const resp = await Super.toggleElectronicBillingMode(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    UpdateEnforceCustomerCredit: async (payload) => {
        try {
            const resp = await Super.updateEnforceCustomerCredit(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    UpdateTipPercentage: async (payload) => {
        try {
            const resp = await Super.updateTipPercentage(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    UpdateChurnRisk: async (payload) => {
        try {
            const UpdateCompanySetting = require('./classes/UpdateCompanySetting')
            const updateCompanySetting = new (UpdateCompanySetting)({ company_id: payload.company_id })
            const resp = await updateCompanySetting.updateChurnRisk(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    saveAdminAccount: async (payload) => {
        try {
            const resp = await Super.saveAdminAccount(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    createDataBackup: async (payload) => {
        try {
            const resp = await Super.createDataBackup(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    getDataBaseBackups: async (payload) => {
        try {
            const resp = await Super.getDataBaseBackups(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    archiveCompanyCascade: async (payload) => {
        try {
            const resp = await Super.archiveCompanyCascade(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
}
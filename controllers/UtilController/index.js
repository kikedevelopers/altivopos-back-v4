const Util = require("./classes/Util")

module.exports = {
    GetCountries: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getCountries(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetDepartments: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getDepartments(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetMunicipalities: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getMunicipalities(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetTypeDocumentIdentifications: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getTypeDocumentIdentifications(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetTypeLiabilities: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getTypeLiabilities(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetTypeOrganizations: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getTypeOrganizations(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetTypeRegimes: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getTypeRegimes(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    GetTypesPayment: async (payload={}) => {
        try {
            const util = new Util()
            const data = await util.getTypePaymentsMode(payload)
            return data
        } catch (error) {
            throw error
        }
    },
}
const Retail = require("./classes/Retail")

module.exports = {
    saveOrder: async (payload) => {
        try {
            return await Retail.saveOrder(payload)
        } catch (error) {
            throw error
        }
    },
    closeOrder: async (payload) => {
        try {
            return await Retail.closeOrder(payload)
        } catch (error) {
            throw error
        }
    },
    archiveOrder: async (payload) => {
        try {
            return await Retail.archiveOrder(payload)
        } catch (error) {
            throw error
        }
    },
    getOrder: async (payload) => {
        try {
            return await Retail.getOrder(payload)
        } catch (error) {
            throw error
        }
    },
}
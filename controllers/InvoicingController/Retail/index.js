const Retail = require("./classes/Retail")

module.exports = {
    saveOrder: async (payload) => {
        try {
            return await Retail.saveOrder(payload)
        } catch (error) {
            throw error
        }
    },
    saveQuote: async (payload) => {
        try {
            return await Retail.saveQuote(payload)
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
    getQuote: async (payload) => {
        try {
            return await Retail.getQuote(payload)
        } catch (error) {
            throw error
        }
    },
    convertQuoteToOrder: async (payload) => {
        try {
            return await Retail.convertQuoteToOrder(payload)
        } catch (error) {
            throw error
        }
    },
}
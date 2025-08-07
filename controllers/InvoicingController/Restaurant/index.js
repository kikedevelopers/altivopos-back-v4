const Restaurant = require('./classes/Restaurant')

module.exports = {
    saveOrder: async (payload) => {
        try {
            return await Restaurant.saveOrder(payload)
        } catch (error) {
            throw error
        }
    },
    updateOrder: async (payload) => {
        try {
            return await Restaurant.updateOrder(payload)
        } catch (error) {
            throw error
        }
    },
    closeOrder: async (payload) => {
        try {
            return await Restaurant.closeOrder(payload)
        } catch (error) {
            throw error
        }
    },
    archiveOrder: async (payload) => {
        try {
            return await Restaurant.archiveOrder(payload)
        } catch (error) {
            throw error
        }
    },
   
    getOrders: async (payload) => {
        try {
            return await Restaurant.getOrders(payload)
        } catch (error) {
            throw error
        }
    },
    getOrder: async (payload) => {
        try {
            return await Restaurant.getOrder(payload)
        } catch (error) {
            throw error
        }
    },
    getRemissionById: async (payload) => {
        try {
            return await Restaurant.getRemissionById(payload)
        } catch (error) {
            throw error
        }
    },

    // Mesas
    saveTable: async (payload) => {
        try {
            return await Restaurant.saveTable(payload)
        } catch (error) {
            throw error
        }
    },
    saveTableCategory: async (payload) => {
        try {
            return await Restaurant.saveTableCategory(payload)
        } catch (error) {
            throw error
        }
    },
    findAllTables: async (payload) => {
        try {
            return await Restaurant.findAllTables(payload)
        } catch (error) {
            throw error
        }
    },
    findTable: async (payload) => {
        try {
            return await Restaurant.findTable(payload)
        } catch (error) {
            throw error
        }
    },
    findAllTableCategories: async (payload) => {
        try {
            return await Restaurant.findAllTableCategories(payload)
        } catch (error) {
            throw error
        }
    },
    findTableCategory: async (payload) => {
        try {
            return await Restaurant.findTableCategory(payload)
        } catch (error) {
            throw error
        }
    },

    // Estaciones de comida
    saveFoodStation: async (payload) => {
        try {
            return await Restaurant.saveFoodStation(payload)
        } catch (error) {
            throw error
        }
    },
    getAllFoodStations: async (payload) => {
        try {
            return await Restaurant.getAllFoodStations(payload)
        } catch (error) {
            throw error
        }
    },
}
const SaveFixedExpense = require('./classes/SaveFixedExpense')
const FindFixedExpenses = require('./classes/FindFixedExpenses')
const ArchivedFixedExpense = require('./classes/ArchivedFixedExpense')
const PayFixedExpense = require('./classes/PayFixedExpense')

module.exports = {
    SaveFixedExpense: async (payload) => {
        try {
            const saveFixedExpense = new SaveFixedExpense()
            return await saveFixedExpense.exec(payload)
        } catch (error) {
            throw error
        }
    },

    GetAllFixedExpenses: async (payload) => {
        try {
            const findFixedExpenses = new FindFixedExpenses()
            return await findFixedExpenses.exec(payload)
        } catch (error) {
            throw error
        }
    },

    GetFixedExpense: async (payload) => {
        try {
            const findFixedExpenses = new FindFixedExpenses()
            return await findFixedExpenses.exec(payload)
        } catch (error) {
            throw error
        }
    },

    ArchivedFixedExpense: async (payload) => {
        try {
            const archivedFixedExpense = new ArchivedFixedExpense()
            return await archivedFixedExpense.exec(payload)
        } catch (error) {
            throw error
        }
    },

    PayFixedExpense: async (payload) => {
        try {
            const payFixedExpense = new PayFixedExpense()
            return await payFixedExpense.exec(payload)
        } catch (error) {
            throw error
        }
    },
}

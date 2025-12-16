const VariableExpense = require("./classes/VariableExpense")

module.exports = {
    saveExpense: async (payload) => {
        try {
            return await VariableExpense.save(payload)
        } catch (error) {
            throw error
        }
    },
    updateExpense: async (payload) => {
        try {
            return await VariableExpense.update(payload)
        } catch (error) {
            throw error
        }
    },
    getExpenses: async (payload) => {
        try {
            return await VariableExpense.getAll(payload)
        } catch (error) {
            throw error
        }
    },
}
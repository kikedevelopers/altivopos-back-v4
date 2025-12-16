module.exports = class VariableExpense {
    constructor(){}

    static async save(payload){
        try {
            const session = await require('mongoose').startSession()
            const SaveVariableExpense = require('./SaveVariableExpense')
            const saveVariableExpense = new SaveVariableExpense({ session })
            return await saveVariableExpense.exec(payload)
        } catch (error) {
            throw error
        }
    }

    static async update(payload){
        try {
            const session = await require('mongoose').startSession()
            const UpdateVariableExpense = require('./UpdateVariableExpense')
            const updateVariableExpense = new UpdateVariableExpense({ session })
            return await updateVariableExpense.exec(payload)
        } catch (error) {
            throw error
        }
    }
    
    static async getAll(payload){
        try {
            const FindVariableExpenses = require('./FindVariableExpenses')
            const findVariableExpenses = new FindVariableExpenses()
            return await findVariableExpenses.exec(payload)
        } catch (error) {
            throw error
        }
    }
}
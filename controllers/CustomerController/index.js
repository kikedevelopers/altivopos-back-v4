const SaveCustomer = require("./classes/SaveCustomer")

module.exports = {
    SaveCustomer: async (payload) => {
        try {
            const saveCustomer = new SaveCustomer()
            return await saveCustomer.exec(payload)
        } catch (error) {
            throw error
        }
    }
}
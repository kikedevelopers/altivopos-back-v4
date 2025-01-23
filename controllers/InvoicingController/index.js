const Invoicing = require('./classes/Invoicing')

module.exports = {
    SaveInvoice: async (payload) => {
        try {
            const resp = await Invoicing.enterOrder(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
}
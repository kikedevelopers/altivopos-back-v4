const Invoicing = require('./classes/Invoicing')

module.exports = {
    invoiceDetails: async (payload) => {
        try {
            return await Invoicing.invoiceDetails(payload)
        } catch (error) {
            throw error
        }
    },
    salesReport: async (payload) => {
        try {
            return await Invoicing.salesReport(payload)
        } catch (error) {
            throw error
        }
    },
}
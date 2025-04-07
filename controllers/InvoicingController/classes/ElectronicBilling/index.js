module.exports = class ElectronicBilling {
    constructor(){}

    static async ElectronicSaleInvoice(payload){
        try {
            const ElectronicSaleInvoice = require('./ElectronicSaleInvoice')
            const { apidian_token, ...data } = (payload || {})
            const electronicSaleInvoice = new ElectronicSaleInvoice({ company_apidian_token: apidian_token })
            return await electronicSaleInvoice.exec(data)
        } catch (error) {
            throw error
        }
    }
}
module.exports = class ElectronicBilling {
    constructor(){}

    static async ElectronicSaleInvoice(payload){
        try {
            const ElectronicSaleInvoice = require('./ElectronicSaleInvoice')
            const electronicSaleInvoice = new ElectronicSaleInvoice()
            return await electronicSaleInvoice.exec(payload)
        } catch (error) {
            throw error
        }
    }
}
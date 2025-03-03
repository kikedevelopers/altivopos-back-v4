module.exports = class Payment {
    constructor({ session, enable_transaction=true }){
        this.session = session;
        this.enable_transaction = enable_transaction;
    }

    async insert(payload){
        const session = this.session || await require('mongoose').startSession()
        const RecordPaymentPosInvoice = require('./RecordPaymentPosInvoice')
        const registerPayment = new RecordPaymentPosInvoice({ session, enable_transaction: this.enable_transaction })
        return await registerPayment.exec(payload)
    }
}
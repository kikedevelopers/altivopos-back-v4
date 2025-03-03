module.exports = class Movements {
    constructor({ session, enable_transaction=true }){
        this.session = session;
        this.enable_transaction = enable_transaction;
    }

    async registerPayment(payload){
        const session = this.session || await require('mongoose').startSession()
        const Payment = require('./Payments')
        const payment = new Payment({
            session,
            enable_transaction: this.enable_transaction
        })
        return await payment.insert(payload)
    }
}
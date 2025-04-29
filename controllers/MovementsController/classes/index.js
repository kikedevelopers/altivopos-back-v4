module.exports = class Movements {
    constructor(props){
        const { session, enable_transaction=true } = (props || {})
        this.session = session;
        this.enable_transaction = enable_transaction;
    }

    /**
     * @deprecated Esta función será eliminada en futuras versiones. 
     * Por favor use el nuevo método para registrar pagos (registerPaymentPosInvoice).
     * @param {Object} payload - Datos del pago a registrar
     * @param {string} payload.invoice_id - ID de la factura
     * @param {string} payload.company_id - ID de la compañía
     * @param {number} payload.amount - Monto del pago
     * @returns {Promise<Object>} Información del pago registrado
     */
    async registerPayment(payload){
        const session = this.session || await require('mongoose').startSession()
        const Payment = require('./Payments')
        const payment = new Payment({
            session,
            enable_transaction: this.enable_transaction
        })
        return await payment.insert(payload)
    }

    async registerPaymentPosInvoice(payload, config){
        const Payment = require('./Payments')
        const payment = new Payment()
        return await payment.addRemissionPayment(payload, config)
    }
}
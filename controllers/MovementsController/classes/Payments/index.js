module.exports = class Payment {
    constructor(props){
        const { session, enable_transaction=true } = (props || {})
        this.session = session;
        this.enable_transaction = enable_transaction;
    }

    /**
     * @deprecated Esta función será eliminada en futuras versiones. 
     * Por favor use directamente (addRemissionPayment).
     * @param {Object} payload - Datos del pago a registrar
     * @param {string} payload.invoice_id - ID de la factura
     * @param {string} payload.company_id - ID de la compañía
     * @param {number} payload.amount - Monto del pago
     * @returns {Promise<Object>} Información del pago registrado
     */
    async insert(payload){
        const session = this.session || await require('mongoose').startSession()
        const RecordPaymentPosInvoice = require('./RecordPaymentPosInvoice')
        const registerPayment = new RecordPaymentPosInvoice({ session, enable_transaction: this.enable_transaction })
        return await registerPayment.exec(payload)
    }

    async addRemissionPayment(payload, config){
        const { use_redis=false, REDIS_KEY_ORDER_DATA="" } = (config || {})
        const AddRemissionPayment = require('./AddRemissionPayment')
        const addRemissionPayment = new AddRemissionPayment({ use_redis, REDIS_KEY_ORDER_DATA })
        return await addRemissionPayment.exec(payload)

    }
}
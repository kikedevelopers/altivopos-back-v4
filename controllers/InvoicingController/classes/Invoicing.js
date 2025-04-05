module.exports = class Invoicing {
    constructor(){}

    static async enterOrder(payload){ // Registrar un pedido
        const SaveOrder = require('./Order/SaveOrder')
        const saveOrder = new SaveOrder()
        return await saveOrder.exec(payload)
    }

    static async closeOrder(payload, config){ // Cerrar pedido (convertir en una venta)
        const { session=undefined } = (config || {})
        const CloseOrder = require('./Order/CloseOrder')
        const closeOrder = new CloseOrder({ session })
        return await closeOrder.exec(payload)
    }

    static async registerPayments(payload, config){ // Ingresar nuevos pagos
        const { session=undefined } = (config || {})
        const EnterPayment = require("./Payments/EnterPayment")
        const enterPayment = new EnterPayment({ session })
        return await enterPayment.exec(payload)
    }

    static async getRemission(payload, config){ // Obtener remisión
        const { session=undefined } = (config || {})
        const FindInvoice = require('./FindInvoice')
        const invoice = new FindInvoice({ session })
        return await invoice.getRemission(payload, config)
    }
}
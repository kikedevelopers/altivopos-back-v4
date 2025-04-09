
module.exports = class Retail {
    constructor(){}

    static async saveOrder(payload){
        try {
            const session = await require('mongoose').startSession()
            const SaveOrder = require('./Order/SaveOrder')
            const saveOrder = new SaveOrder({ session })
            return await saveOrder.exec(payload)
        } catch (error) {
            throw error
        }
    }

    static async closeOrder(payload){
        const session = await require('mongoose').startSession()
        await session.startTransaction()
        try {

            const { order_id, company_id, amount=0, generate_electronic_invoice=false, apidian_token, is_credit=false, expiration_date, ...data } = (payload || {})
            
            // start close order
            const CloseOrder = require('./Order/CloseOrder')
            const closeOrder = new CloseOrder({ session, enable_session_usage: false })
            const remission = await closeOrder.exec({ order_id, company_id })
            // end close order

            const can_you_process_payments = (remission.invoice_type === "remission") && (amount > 0) && (is_credit === false)
            if( (can_you_process_payments === true) ){ // Procesa pagos
                const Movement = require('../../../MovementsController/classes')
                const movement = new Movement({ session, enable_transaction: false })
                await movement.registerPayment({...data, amount, invoice_id: order_id, company_id})
            }

            const Remission = require('./Remission')
            const invoice = await Remission.getOne({ company_id, remission_id: order_id }, { session })

            const can_you_generate_an_electronic_invoice = (generate_electronic_invoice === true) && Boolean(invoice?._id) && (is_credit === false)
            if( can_you_generate_an_electronic_invoice === true ){ // Genera factura electronica DIAN
                const electronicBilling = require('../../classes/ElectronicBilling')
                const electronic_invoice_data = await electronicBilling.ElectronicSaleInvoice({...invoice, apidian_token})
                await Remission.updateElectronicInvoiceData({ invoice_id: invoice._id, company_id, ...(electronic_invoice_data || {}) }, { session })
            }

            if( Boolean(invoice?._id) && (is_credit === true) ){
                await Remission.assignCreditDueDate({ invoice_id: invoice._id, company_id, expiration_date, ...(data || {}) }, { session })
            }
            throw ":D"
            await session.commitTransaction()
            return invoice
        } catch (error) {
            await session.abortTransaction()
            throw error
        }finally{
            await session.endSession()
        }
    }
}
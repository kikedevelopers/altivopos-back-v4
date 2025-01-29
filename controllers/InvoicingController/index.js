const Invoicing = require('./classes/Invoicing')

module.exports = {
    SaveInvoice: async (payload) => {
        try {
            const resp = await Invoicing.enterOrder(payload)
            return resp
        } catch (error) {
            throw error
        }
    },
    CloseOrder: async (payload) => {
        // Inicializar session de mongodb
        const MongoSession = require('../../classes/MongoSession')
        const mongo_session = new MongoSession()
        await mongo_session.startSession()

        try {
            await mongo_session.startTransaction()

            const { company_id, order_id, payments, user, generate_electronic_document, apidian_token } = (payload || {})

            const order = await Invoicing.closeOrder({ company_id, order_id }, { session: mongo_session.session })

            if( Array.isArray(payments) && payments.length >= 1 ){ // Si enviaron pagos, los procesa.
                await Invoicing.registerPayments({ company_id, invoice_id: order_id, payments, user }, { session: mongo_session.session })
            }else{
                // En caso de no enviar pagos se auto-asigna el método de pago (por defecto crédito).
                const EnterPayment = require('./classes/Payments/EnterPayment')
                const payment = new EnterPayment({
                    company_id,
                    invoice_id: order_id,
                    session: mongo_session.session
                })
                payment.defInvoicePaymentMethod({ balance: order.balance, createdAt: order.createdAt }, { autoAssign: true })
            }

            let resp = await Invoicing.getRemission({ company_id, remission_id: order_id }, { session: mongo_session.session })

            if( generate_electronic_document === true ){ // Si se desea generar el documento electrónico
                await Invoicing.generateElectronicSalesInvoice({...resp, apidian_token, user, company_id })
            }
            // console.log(resp)
            throw ":D"
            await mongo_session.commitTransaction()
            return resp
        } catch (error) {
            await mongo_session.abortTransaction()
            throw error
        }finally {
            await mongo_session.endSession()
        }
    },
}
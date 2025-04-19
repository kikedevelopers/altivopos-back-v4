const MongoSession = require("../../../classes/MongoSession");
const HttpError = require("../../../classes/HttpError");

module.exports = class AddPaymentsPurchase extends MongoSession {
    constructor({ session }) {
        super(session)
    }

    async addPaymentToPurchase(payload) {
        await this.startTransaction();
        try {
            
            const { purchase_id, company_id, payments, user } = payload;
            
            // Usar EnterPayment sin modificaciones
            const EnterPayment = require('./PaymentsPurchase/EnterPayment');
            const enterPayment = new EnterPayment({
                session: this.session,
                purchase_id,
                company_id
            });
            
            // Registrar el abono
            const result = await enterPayment.exec({
                purchase_id,
                company_id,
                payments,
                user
            });
            
            // Registrar el movimiento financiero si es necesario
            const PurchasePaymentMovement = require('../../FinancialManagementController/classes/Movements/classes/PurchasePaymentMovement');
            
            for (const payment of payments) {
                const purchasePaymentMovement = new PurchasePaymentMovement({ session: this.session });
                await purchasePaymentMovement.exec({
                    purchase_id,
                    company_id,
                    amount: payment.amount,
                    payment_channel: payment.payment_channel,
                    means_of_payment: payment.means_of_payment,
                    user
                });
            }
            
            await this.commitTransaction();
            return result;
        } catch (error) {
            await this.abortTransaction();
            throw new HttpError(error.message, 500);
        } finally {
            await this.endSession();
        }
    }
}
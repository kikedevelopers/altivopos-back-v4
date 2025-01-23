module.exports = class Invoicing {
    constructor(){}

    static async enterOrder(payload){
        const SaveOrder = require('./Order/SaveOrder')
        const saveOrder = new SaveOrder()
        return await saveOrder.exec(payload)
    }
}
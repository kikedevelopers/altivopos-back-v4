module.exports = class Order {
    constructor(){}

    async save(payload){
        const SaveOrder = require('./SaveOrder')
        const session = await require('mongoose').startSession()
        const saveOrder = new SaveOrder({ session })
        return await saveOrder.exec(payload)
    }
}
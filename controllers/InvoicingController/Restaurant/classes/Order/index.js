module.exports = class Order {
    constructor(){}

    async save(payload){
        const SaveOrder = require('./SaveOrder')
        const session = await require('mongoose').startSession()
        const saveOrder = new SaveOrder({ session })
        return await saveOrder.exec(payload)
    }

    static async getOne(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders({})
        return await findOrder.one(payload)
    }

    static async getRestaurantOrders(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders({})
        return await findOrder.getRestaurantOrders(payload)
    }
}
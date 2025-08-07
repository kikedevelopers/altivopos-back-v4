module.exports = class Order {
    constructor(){}

    async save(payload){
        const SaveOrder = require('./SaveOrder')
        const saveOrder = new SaveOrder()
        return await saveOrder.exec(payload)
    }

    async update(payload){
        const UpdateOrder = require('./UpdateOrder')
        const updateOrder = new UpdateOrder()
        return await updateOrder.exec(payload)
    }

    async closeOrder(payload, config){
        const CloseOrder = require('./CloseOrder')
        const { REDIS_KEY_ORDER_DATA="" } = (config || {})

        if( (REDIS_KEY_ORDER_DATA.trim() === "") ) throw new Error("REDIS_KEY_ORDER_DATA is required")
        const closeOrder = new CloseOrder({ REDIS_KEY_ORDER_DATA })
        return await closeOrder.exec(payload)
    }

    static async getOrders(payload){
        const FindOrders = require('./FindOrders')
        const findOrders = new FindOrders(payload)
        return await findOrders.getOrders(payload)
    }

    static async getOne(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders(payload)
        return await findOrder.one(payload)
    }

    static async getRemissionById(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders(payload)
        return await findOrder.getRemissionById(payload)
    }

    static async getRestaurantOrders(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders(payload)
        return await findOrder.getRestaurantOrders(payload)
    }
}
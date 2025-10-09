module.exports = class Order {
    constructor(props){
        const { session, enable_session_usage=true } = (props || {})
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    async save(payload){
        const SaveOrder = require('./SaveOrder')
        const session = await require('mongoose').startSession()
        const saveOrder = new SaveOrder({ session })
        return await saveOrder.exec(payload)
    }

    async closeOrder(payload){
        const CloseOrder = require('./CloseOrder')
        const session = this.session || await require('mongoose').startSession()
        const closeOrder = new CloseOrder({
            session,
            enable_session_usage: this.enable_session_usage
        })
        return await closeOrder.exec(payload)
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

    static async getOrder(payload){
        const FindOrders = require('./FindOrders')
        const findOrder = new FindOrders({})
        return await findOrder.one(payload)
    }
}
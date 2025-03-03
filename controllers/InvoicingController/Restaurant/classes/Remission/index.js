module.exports = class Remission {
    constructor(props){
        const { session, enable_session_usage=true } = (props || {})
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    // async save(payload){
    //     const SaveOrder = require('./SaveOrder')
    //     const session = await require('mongoose').startSession()
    //     const saveOrder = new SaveOrder({ session })
    //     return await saveOrder.exec(payload)
    // }

    static async getOne(payload, config){
        const { session } = (config || {})
        const FindRemissions = require('./FindRemissions')
        const findRemissions = new FindRemissions({ session })
        return await findRemissions.one(payload)
    }

    static async restaurantUserSales(payload, config){
        const { session } = (config || {})
        const FindRemissions = require('./FindRemissions')
        const findRemissions = new FindRemissions({ session })
        return await findRemissions.restaurant_UserSales(payload)
    }

    // static async getRestaurantOrders(payload){
    //     const FindOrders = require('./FindOrders')
    //     const findOrder = new FindOrders({})
    //     return await findOrder.getRestaurantOrders(payload)
    // }
}
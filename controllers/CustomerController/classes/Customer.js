module.exports = class Customer {
    constructor(){}

    async pos(payload){
        try {
            const GetCustomer = require('./GetCustomer')
            const getCustomer = new GetCustomer()
            return await getCustomer.pos(payload)
        } catch (error) {
            throw error
        }
    }
}
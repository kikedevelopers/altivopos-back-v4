module.exports = class Restaurant {
    constructor(){}

    static async saveOrder(payload){
        try {
            const Order = require('./Order')
            const order = new Order()
            return await order.save(payload)
        } catch (error) {
            throw error
        }
    }

    static async closeOrder(payload){
        const session = await require('mongoose').startSession()
        await session.startTransaction()
        try {

            const { order_id, company_id, amount=0, ...data } = (payload || {})

            // start close order
            const Order = require('./Order')
            const order = new Order({ session, enable_session_usage: false })
            const remission = await order.closeOrder({ order_id, company_id })
            // end close order

            if( (remission.invoice_type === "remission") && (amount > 0) ){
                const Movement = require('../../../MovementsController/classes')
                const movement = new Movement({ session, enable_transaction: false })
                await movement.registerPayment({...data, amount, invoice_id: order_id, company_id})
            }

            const Remission = require('./Remission')
            const invoice = await Remission.getOne({ company_id, remission_id: order_id }, { session })

            await session.commitTransaction()
            return invoice
        } catch (error) {
            await session.abortTransaction()
            throw error
        }finally{
            await session.endSession()
        }
    }

    static async getOrder(payload){
        try {
            const Order = require('./Order')
            return await Order.getOne(payload)
        } catch (error) {
            throw error
        }
    }

    static async findAllTables(payload){
        try {
            const Table = require('./Tables')
            let tables = await Table.findAll(payload)
            return tables
        } catch (error) {
            throw error
        }
    }

    static async findTable(payload){
        try {
            const Table = require('./Tables')
            let tables = await Table.findOne(payload)
            return tables
        } catch (error) {
            throw error
        }
    }

    static async findAllTableCategories(payload){
        try {
            const Table = require('./Tables')
            let categories = await Table.findAllCategories(payload)
            return categories
        } catch (error) {
            throw error
        }
    }

    static async findTableCategory(payload){
        try {
            const Table = require('./Tables')
            let category = await Table.findOneCategory(payload)
            return category
        } catch (error) {
            throw error
        }
    }

    static async saveTable(payload){
        try {
            const Table = require('./Tables')
            let table = null
            if( (Boolean(payload?.table_id) === false) ){
                table = await Table.save(payload)
            }else{
                table = await Table.update(payload)
            }
            return table
        } catch (error) {
            throw error
        }
    }
    
    static async saveTableCategory(payload){
        try {
            const Table = require('./Tables')
            let table = null
            if( (Boolean(payload?.table_category_id) === false) ){
                table = await Table.saveCategory(payload)
            }else{
                table = await Table.updateCategory(payload)
            }
            return table
        } catch (error) {
            throw error
        }
    }

    static async saveFoodStation(payload){
        try {
            const FoodStations = require('./FoodStations')
            const foodStations = new FoodStations()
            return await foodStations.save(payload)
        } catch (error) {
            throw error
        }
    }

    static async getAllFoodStations(payload){
        try {
            const FoodStations = require('./FoodStations')
            return await FoodStations.get(payload)
        } catch (error) {
            throw error
        }
    }
}
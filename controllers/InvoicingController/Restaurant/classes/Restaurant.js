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
}
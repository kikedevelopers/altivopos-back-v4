module.exports = class Tables {
    constructor(){}

    static async findAll(payload){
        const FindTable = require('./FindTable')
        const findTable = new FindTable()
        return await findTable.all(payload)
    }

    static async findOne(payload){
        const FindTable = require('./FindTable')
        const findTable = new FindTable()
        return await findTable.one(payload)
    }

    static async getPos(payload){
        const FindTable = require('./FindTable')
        const findTable = new FindTable()
        return await findTable.pos(payload)
    }

    static async findAllCategories(payload){
        const FindTableCategories = require('./FindTableCategories')
        const findTableCategories = new FindTableCategories()
        return await findTableCategories.all(payload)
    }

    static async findOneCategory(payload){
        const FindTableCategories = require('./FindTableCategories')
        const findTableCategories = new FindTableCategories()
        return await findTableCategories.one(payload)
    }

    static async save(payload){
        const session = await require('mongoose').startSession();
        const SaveTable = require('./SaveTable')
        const saveTable = new SaveTable({ session })
        return await saveTable.exec(payload)
    }

    static async update(payload){
        const session = await require('mongoose').startSession();
        const UpdateTable = require('./UpdateTable')
        const updateTable = new UpdateTable({ session })
        return await updateTable.exec(payload)
    }

    static async saveCategory(payload){
        const session = await require('mongoose').startSession();
        const SaveTableCategory = require('./SaveTableCategory')
        const saveTableCategory = new SaveTableCategory({ session })
        return await saveTableCategory.exec(payload)
    }
    
    static async updateCategory(payload){
        const session = await require('mongoose').startSession();
        const UpdateTableCategory = require('./UpdateTableCategory')
        const updateTableCategory = new UpdateTableCategory({ session })
        return await updateTableCategory.exec(payload)
    }
    static async syncTableState(payload){
        const SyncTableState = require('./SyncTableState')
        const syncTableState = new SyncTableState()
        return await syncTableState.syncTableStatesWithBulkWrite(payload)
    }
}
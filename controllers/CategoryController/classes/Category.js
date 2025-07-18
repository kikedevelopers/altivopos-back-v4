module.exports = class Category {
    constructor() {
        this.category_model = require('../../../database/models/Category');
    }

    async create(payload){
        const session = await require('mongoose').startSession();
        const SaveCategory = require("./SaveCategory")

        const saveCategory = new SaveCategory({
            category_model: this.category_model,
            session,
        })

        return await saveCategory.exec(payload)
    }

    async update(payload){
        const session = await require('mongoose').startSession();
        const UpdateCategory = require("./UpdateCategory")

        const updateCategory = new UpdateCategory({
            category_model: this.category_model,
            session,
        })

        return await updateCategory.exec(payload)
    }
    
    async getAll(payload){
        const FindCategory = require("./FindCategory")

        const findCategory = new FindCategory({
            category_model: this.category_model,
        })

        return await findCategory.all(payload)
    }

    async getAllCategoriesByCompany(payload){
        const FindCategory = require("./FindCategory")

        const findCategory = new FindCategory({
            category_model: this.category_model,
        })

        return await findCategory.allCategoriesByCompany(payload)
    }

    async getOne(payload){
        const FindCategory = require("./FindCategory")

        const findCategory = new FindCategory({
            category_model: this.category_model,
        })

        return await findCategory.one(payload)
    }
    
    async getPos(payload){
        const FindCategory = require("./FindCategory")

        const findCategory = new FindCategory({
            category_model: this.category_model,
        })

        return await findCategory.pos(payload)
    }

    async changeStatus(payload){
        const ChangeStatusCategory = require("./ChangeStatusCategory")

        const changeStatusCategory = new ChangeStatusCategory()

        return await changeStatusCategory.exec(payload)
    }

}
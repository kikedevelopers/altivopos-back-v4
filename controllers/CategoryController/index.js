const Category = require("./classes/Category")

module.exports = {
    SaveCategory: async (payload) => {
        try {
            if( (Boolean(payload?.category_id) === true) ) return await new Category().update(payload)
            return await new Category().create(payload)
        } catch (error) {
            throw error
        }
    },
    GetCategories: async (payload) => {
        try {
            return await new Category().getAll(payload)
        } catch (error) {
            throw error
        }
    },
    GetCategoriesByCompany: async (payload) => {
        try {
            return await new Category().getAllCategoriesByCompany(payload)
        } catch (error) {
            throw error
        }
    },
    GetCategory: async (payload) => {
        try {
            return await new Category().getOne(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeStatusCategory: async (payload) => {
        try {
            return await new Category().changeStatus(payload)
        } catch (error) {
            throw error
        }
    },
}
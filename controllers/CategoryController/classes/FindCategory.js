module.exports = class FindCategory {
    constructor({ category_model, company_id, category_id }) {
        this.category_model = category_model;
        this.company_id = company_id;
        this.category_id = category_id;
    }

    #isValidObjectId = require('mongoose').isValidObjectId
    #HttpError = require('../../../classes/HttpError')
    #model_product = require('../../../database/models/Product')

    async all({ company_id }){
        try {
            const compony_oid = this.#company_oid(company_id);

            const categories = await this.category_model.find({
                    company: compony_oid,
                    isArchived: false,
                })
                .select({ updatedAt: 0, company: 0 })
                .sort({ createdAt: -1 })
                .lean()

            if( categories.length >= 1 ){
                const categories_ids = categories.map((category) => (category?._id) )
                const products = await this.#model_product.find({ company: compony_oid, category: { $in: categories_ids }, isArchived: false }).select({ category: 1 }).lean()
                categories.forEach((category) => {
                    category.products_length = products.filter((product) => product.category.equals(category._id) ).length
                })
            }

            return categories
        } catch (error) {
            throw error
        }
    }

    
    async allCategoriesByCompany({ company_id }){
        try {
            const compony_oid = this.#company_oid(company_id);

            const categories = await this.category_model.find({
                    company: compony_oid
                })
                .select({ updatedAt: 0, company: 0 })
                .sort({ createdAt: -1 })
                .lean()

            if( categories.length >= 1 ){
                const categories_ids = categories.map((category) => (category?._id) )
                const products = await this.#model_product.find({ company: compony_oid, category: { $in: categories_ids }, isArchived: false }).select({ category: 1 }).lean()
                categories.forEach((category) => {
                    category.products_length = products.filter((product) => product.category.equals(category._id) ).length
                })
            }

            return categories
        } catch (error) {
            throw error
        }
    }

    async one({ category_id, company_id }){
        try {
            const compony_oid = this.#company_oid(company_id);
            const category_oid = this.#category_oid(category_id);

            const category = await this.category_model.findOne({
                    _id: category_oid,
                    company: compony_oid,
                })
                .select({ updatedAt: 0, company: 0 })
                .lean()

            return category
        } catch (error) {
            throw error
        }
    }

    async pos({ company_id }){
        try {
            const company_oid = this.#company_oid(company_id);

            const categories = await this.category_model.find({
                    company: company_oid,
                    isArchived: false,
                })
                .select({ name: 1 })
                .lean()

            if( categories.length >= 1 ){
                const categories_ids = categories.map((category) => (category?._id) )
                const products = await this.#model_product.find({ company: company_oid, category: { $in: categories_ids }, isArchived: false }).select({ category: 1 }).lean()
                categories.forEach((category) => {
                    category.products_length = products.filter((product) => product.category.equals(category._id) ).length || 0
                })
            }

            return categories
        } catch (error) {
            throw error
        }
    }

    #category_oid(category_id){
        const category_oid = this.category_id || category_id;
        if( this.#isValidObjectId(category_oid) === false ) throw new this.#HttpError('El identificador de la categoría no es valido.', 400, 'INVALID_ID')
        return category_oid
    }

    #company_oid(company_id){
        const company_oid = this.company_id || company_id;
        if( this.#isValidObjectId(company_oid) === false ) throw new this.#HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }

}
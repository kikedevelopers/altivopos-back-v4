module.exports = class FindTableCategories {
    constructor(){}

    #HttpError = require('../../../../../classes/HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #model_table = require('../../../../../database/models/Tables');
    #model_table_category = require('../../../../../database/models/TableCategory');

    async all({ company_id }){
        if( (this.#isValidObjectId(company_id) === false) ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')

        const table_categories = await this.#model_table_category.find({
                company: company_id,
                isArchived: false,
            })
            .select({ name: 1, createdAt: 1 })
            .sort({ createdAt: -1 })
            .lean()

        const table_category_ids = table_categories.map((category) => (category?._id) )
        const tables = await this.#model_table.find({ company: company_id, table_category: {$in: table_category_ids}, isArchived: false, }).select({ table_category: 1, }).lean()

        table_categories.forEach(category => {
            category.tables = tables.filter((table) => table.table_category.equals(category._id) ).length
        });

        return table_categories
    }

    async one({ company_id, table_category_id }){
        if( (this.#isValidObjectId(company_id) === false) ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if( (this.#isValidObjectId(table_category_id) === false) ) throw new this.#HttpError("El identificador de la categoría es requerido.", 400, 'VALIDATION_ERROR')

        const category = await this.#model_table_category.findOne({ _id: table_category_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .sort({ createdAt: -1 })
            .lean()

        category.tables = await this.#model_table.countDocuments({ company: company_id, table_category: table_category_id }).lean()

        return category
    }
}
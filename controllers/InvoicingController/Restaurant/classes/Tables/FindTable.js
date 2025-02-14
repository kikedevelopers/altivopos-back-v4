module.exports = class FindTable {
    constructor(){}

    #HttpError = require('../../../../../classes/HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #model_table = require('../../../../../database/models/Tables');

    async all({ company_id }){
        if( (this.#isValidObjectId(company_id) === false) ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')

        const tables = await this.#model_table.find({ company: company_id })
            .select({ name: 1, table_category: 1, createdAt: 1 })
            .populate({
                path: "table_category",
                select: { name: 1, }
            })
            .sort({ createdAt: -1 })
            .lean()

        return tables
    }
    
    async one({ company_id, table_id }){
        if( (this.#isValidObjectId(company_id) === false) ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')
        if( (this.#isValidObjectId(table_id) === false) ) throw new this.#HttpError("El identificador de la mesa es requerido.", 400, 'VALIDATION_ERROR')

        const table = await this.#model_table.findOne({ _id: table_id, company: company_id })
            .select({ updatedAt: 0, company: 0 })
            .populate({
                path: "table_category",
                select: { name: 1, }
            })
            .sort({ createdAt: -1 })
            .lean()

        return table
    }

    async pos({ company_id }){
        if( (this.#isValidObjectId(company_id) === false) ) throw new this.#HttpError("El identificador del negocio es requerido.", 400, 'VALIDATION_ERROR')

        const tables = await this.#model_table.find({ company: company_id, isArchived: false })
            .populate({ path: "table_category", select: { _id: 0, name: 1 } })
            .select({ updatedAt: 0, company: 0, created_by: 0, isArchived: 0, createdAt: 0 })
            .sort({ createdAt: -1 })
            .lean()

        return tables
    }
}
const MongoSession = require('../../../../../classes/MongoSession');

module.exports = class SaveTableCategory extends MongoSession {
    constructor({ session }){
        super(session)
        this.session = session;
    }

    #model_table_category = require('../../../../../database/models/TableCategory');
    #company_id = null;
    #table_category_id = null;
    #HttpError = require('../../../../../classes/HttpError');
    #isValidObjectId = require('mongoose').isValidObjectId;
    #response = null;


    async exec(data){
        await this.startTransaction()
        try {
            const { z } = require('zod')
            const TableCategoryValidation = require('./TableCategoryValidation')
            const result = TableCategoryValidation.exec(data, {
                extend: {
                    table_category_id: z.any().refine((val) => (this.#isValidObjectId(val) === true), { message: "El identificador de la categoría es requerido." })
                }
            })
            const category = (result || {})
            this.#company_id = category.company
            this.#table_category_id = data.table_category_id

            await this.#save(category)
            await this.#getResult()

            await this.commitTransaction()
            return this.#response
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }

    async #save(payload){
        const exist_category = await this.#model_table_category.countDocuments({ name: { $regex: `^${payload.name}$`, $options: "i" }, company: this.#company_id })
        if( (exist_category >= 1) ) throw new this.#HttpError(`Ya existe una categoría llamada ${payload.name}`, 400, "DUPLICATE_RECORD")
        const { name } = (payload || {})

        const category = await this.#model_table_category.updateOne({
            _id: this.#table_category_id,
            company: this.#company_id,
        }, { $set: { name } }, { session: this.session })

        return category
    }

    async #getResult(){
        const category = await this.#model_table_category.findOne({ _id: this.#table_category_id, company: this.#company_id })
            .session(this.session)
            .select({ updatedAt: 0, company: 0 })
            .lean()

        this.#response = category
        return category

    }

}
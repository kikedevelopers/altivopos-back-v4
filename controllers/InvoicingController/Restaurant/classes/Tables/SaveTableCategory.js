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
    #response = null;


    async exec(data){
        await this.startTransaction()
        try {
            const TableCategoryValidation = require('./TableCategoryValidation')
            const result = TableCategoryValidation.exec(data)
            const category = (result || {})
            this.#company_id = category.company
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
        let new_category = await this.#model_table_category.create([payload], { session: this.session })
        new_category = new_category[0]
        this.#table_category_id = new_category._id
        return new_category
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
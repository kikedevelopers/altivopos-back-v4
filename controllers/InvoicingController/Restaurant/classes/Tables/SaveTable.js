const MongoSession = require('../../../../../classes/MongoSession');

module.exports = class SaveTable extends MongoSession {
    constructor({ session }){
        super(session)
        this.session = session;
        this.company_id = null;
        this.new_table_id = null;
        this.response = null;
        this.HttpError = require('../../../../../classes/HttpError');
    }

    async exec(data){
        await this.startTransaction()
        try {
            const TableValidation = require('./TableValidation')
            const result = TableValidation.exec(data)
            const { table, table_category } = (result || {})
            this.company_id = table.company

            await this.#save(table)
            if( Boolean(table_category) === true ){
                await this.#saveCategory(table_category)
            }
            await this.#getResult()

            await this.commitTransaction()

            return this.response
        } catch (error) {
            await this.abortTransaction()
            throw error
        }finally{
            await this.endSession()
        }
    }

    async #save(data){
        try {
            const Tables = require('../../../../../database/models/Tables')
            let table_count = await Tables.countDocuments({ name: { $regex: `^${data.name}$`, $options: "i" }, company: this.company_id }, { session: this.session })

            if( table_count > 0 ){
                throw new this.HttpError(`Ya existe una mesa con el mismo nombre (${data.name}).`, 400, 'VALIDATION_ERROR')
            }

            let table = await Tables.create([data], { session: this.session })
            table = table[0]
            this.new_table_id = table._id
            return table
        } catch (error) {
            throw error
        }
    }

    async #saveCategory(data){
        try {
            const TableCategory = require('../../../../../database/models/TableCategory')
            const Tables = require('../../../../../database/models/Tables')
            const exist_category = await TableCategory.findOne({ name: { $regex: `^${data.name}$`, $options: "i" }, company: this.company_id })
                .session(this.session)
                .select({ name: 1 })
                .lean()

            let category = null
            if( (Boolean(exist_category?._id) === true) ){
                if( (Boolean(exist_category?._id) === true) && (Boolean(this.new_table_id) === true) ){
                    await Tables.updateOne({ _id: this.new_table_id, company: this.company_id }, { $set: { table_category: exist_category._id } }, { session: this.session })
                }
            }else{
                category = await TableCategory.create([data], { session: this.session })
                category = category[0]
                if( (Boolean(category?._id) === true) && (Boolean(this.new_table_id) === true) ){
                    await Tables.updateOne({ _id: this.new_table_id, company: this.company_id }, { $set: { table_category: category._id } }, { session: this.session })
                }
            }

            return category
        } catch (error) {
            throw error
        }
    }

    async #getResult(data){
        try {
            const Tables = require('../../../../../database/models/Tables')
            const table = await Tables.findOne({ _id: this.new_table_id, company: this.company_id })
                .session(this.session)
                .populate({
                    path: "table_category",
                    select: { name: 1, }
                })
                .select({ name: 1, table_category: 1, createdAt: 1 })
                .lean()
            this.response = table
            return table
        } catch (error) {
            throw error
        }
    }
}
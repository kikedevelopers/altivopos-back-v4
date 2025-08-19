const MongoSession = require('../../../../../classes/MongoSession');

module.exports = class UpdateTable extends MongoSession {
    constructor({ session }){
        super(session)
        this.session = session;
    }

    #isValidObjectId = require('mongoose').isValidObjectId;
    #company_id = null;
    #table_id = null;
    #response = null;

    async exec(data){
        await this.startTransaction()
        try {
            const { z } = require('zod')
            const TableValidation = require('./TableValidation')
            const result = TableValidation.exec(data,{
                extend: {
                    table_id: z.any().refine((value) => (this.#isValidObjectId(value) === true), { message: "El identificador de la mesa es requerido." })
                }
            })
            const { table } = (result || {})
            this.#company_id = table['company']
            this.#table_id = data['table_id']

            await this.#save(table)
            //await this.#saveCategory(table_category)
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

    async #save({ name }){
        try {
            const Tables = require('../../../../../database/models/Tables')
            const table = await Tables.findOneAndUpdate({ _id: this.#table_id, company: this.#company_id }, {
                $set: { name }
            }, { session: this.session })
            return table
        } catch (error) {
            throw error
        }
    }

    async #saveCategory(data){
        console.log("🚀 ~ file: UpdateTable.js:56 ~ data:", data)
        try {
            const TableCategory = require('../../../../../database/models/TableCategory')
            const Tables = require('../../../../../database/models/Tables')
            const exist_category = await TableCategory.findOne({ name: { $regex: `^${data?.name}$`, $options: "i" }, company: this.#company_id })
                .session(this.session)
                .select({ name: 1 })
                .lean()

            let category = null
            if( Boolean(exist_category?._id) === true ){
                await Tables.updateOne({ _id: this.#table_id, company: this.#company_id }, { $set: { table_category: exist_category._id } }, { session: this.session })
            }else{
                category = await TableCategory.create([data], { session: this.session })
                if( (Boolean(category?._id) === true) && (Boolean(this.#table_id) === true) ){
                    await Tables.updateOne({ _id: this.#table_id, company: this.#company_id }, { $set: { table_category: category._id } }, { session: this.session })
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
            const table = await Tables.findOne({ _id: this.#table_id, company: this.#company_id })
                .session(this.session)
                .populate({
                    path: "table_category",
                    select: { name: 1, }
                })
                .select({ name: 1, table_category: 1, createdAt: 1 })
                .lean()
            this.#response = table
            return table
        } catch (error) {
            throw error
        }
    }
}
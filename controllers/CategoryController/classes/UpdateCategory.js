const MongoSession = require('../../../classes/MongoSession');

module.exports = class UpdateCategory {
    constructor({ session, category_model }){
        this.category_model = category_model;
        this.session = session;
    }
    #result = null
    #HttpError = require('../../../classes/HttpError')
    #isValidObjectId = require('mongoose').isValidObjectId

    async exec(payload){
        const transaction = new MongoSession(this.session);
        await transaction.startTransaction();
        try {
            const { z } = require('zod')
            const ValidateCategory = require("./ValidateCategory");
            const category = ValidateCategory.exec(payload, {
                extend: {
                    category_id: z.any().refine((val) => (this.#isValidObjectId(val) === true), { message: "El identificador de la categoría no es valido." })
                }
            })
            await this.#update(category)

            await transaction.commitTransaction()
            return this.#result
        } catch (error) {
            await transaction.abortTransaction()
            throw error
        }finally{
            await transaction.endSession()
        }
    }

    async #update(payload){
        const exist = await this.category_model.countDocuments({ name: { $regex: `^${payload.name}$`, $options: "i" } })

        if( (exist >= 1) ) throw new this.#HttpError(`Ya existe una categoría llamada ${payload.name}`, 400, "DUPLICATE_RECORD")

        const { company, created_by, category_id, ...data } = (payload || {})
        const category = await this.category_model.findOneAndUpdate({ _id: category_id, company }, { $set: { ...data } }, { new: true })
            .session(this.session)
            .lean()
        if( category ){
            this.#result = category
        }else{
            throw new this.#HttpError("No se pudo actualizar la categoría.", 500)
        }
    }
}
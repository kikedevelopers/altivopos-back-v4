const MongoSession = require("../../../classes/MongoSession");

module.exports = class SaveCategory {
    constructor({ session, category_model }){
        this.category_model = category_model;
        this.session = session;
    }
    #result = null
    #HttpError = require('../../../classes/HttpError')

    async exec(payload){
        const transaction = new MongoSession(this.session);
        await transaction.startTransaction();
        try {
            const ValidateCategory = require("./ValidateCategory");
            const category = ValidateCategory.exec(payload)
            await this.#save(category)

            await transaction.commitTransaction()
            return this.#result
        } catch (error) {
            await transaction.abortTransaction()
            throw error
        }finally{
            await transaction.endSession()
        }
    }

    async #save(payload){
        // Validar que no exista otra categoría con el mismo nombre PARA LA MISMA EMPRESA
        const exist = await this.category_model.countDocuments({ 
            name: { $regex: `^${payload.name}$`, $options: "i" },
            company: payload.company  // Añadir filtro por empresa
        })

        if( (exist >= 1) ) throw new this.#HttpError(`Ya existe una categoría llamada ${payload.name}`, 400, "DUPLICATE_RECORD")

        const new_category = await this.category_model.create([payload], { session: this.session })
        const category = new_category[0]
        if( category ){
            this.#result = category
        }else{
            throw new this.#HttpError("No se pudo crear la categoría.", 500)
        }
    }
}
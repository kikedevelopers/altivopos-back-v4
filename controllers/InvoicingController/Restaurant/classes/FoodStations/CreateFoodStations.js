module.exports = class CreateFoodStations {
    constructor(){}

    #model_food_station = require('../../../../../database/models/FoodStation')
    #Validation = require('../../../../../classes/Validation')
    #HttpError = require('../../../../../classes/HttpError')
    #ValidateFoodStation = require('./ValidateFoodStation')

    async exec(payload){
        try {
            const food_station_data = this.#ValidateFoodStation.validate(payload)
            await this.#validateDuplicate(food_station_data) // Validación para prevenir duplicados.
            const new_food_station = await this.#save(food_station_data)

            return new_food_station
        } catch (error) {
            throw error
        }
    }

    async #save(data){
        const food_station = await this.#model_food_station.create(data)
        this.#Validation.oid(food_station?._id, `Ocurrió un error inesperado al registrar la estación <${data?.name || ""}>, no se completo el registro.`)
        return food_station
    }

    async #validateDuplicate(data){
        const { name, company } = (data || {})
        const count_documents = await this.#model_food_station.countDocuments({
                name: { $regex: `^${name}$`, $options: "i" },
                company: company
            })
            .lean()
        
        if( count_documents >= 1 ) throw new this.#HttpError(`Ya existe una estación de comida llamada <${name}>.`, 400)
    }
}
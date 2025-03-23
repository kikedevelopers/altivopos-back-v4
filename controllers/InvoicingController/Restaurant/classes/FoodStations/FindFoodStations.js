module.exports = class FindFoodStations {
    constructor(){}

    #isValidObjectId = require('mongoose').isValidObjectId
    #Validation = require('../.../../../../../../classes/Validation')
    #model_food_station = require('../.../../../../../../database/models/FoodStation')

    async exec(payload){

        try {
            const { company_id, food_station_id } = (payload || {})
            const company_oid = this.#Validation.oid(company_id, "El identificador del negocio es requerido, o no cuenta con un formato valido.")
            const isValidFoodStationId = this.#isValidObjectId(food_station_id)

            if( (isValidFoodStationId === true) ){
                // get one
            }else{
                return await this.#getAll({...payload, company_id: company_oid})
            }

        } catch (error) {
            throw error
        }
    }

    async #getAll(payload){
        try {
            const { company_id } = (payload || {})
            const all_food_stations = await this.#model_food_station.find({
                company: company_id,
                isArchived: false,
            })
            .sort({ createdAt: -1 })
            .select({ company: 0, updatedAt: 0, isArchived: 0 })
            .lean()
            
            return all_food_stations
        } catch (error) {
            throw error
        }
    }
}
module.exports = class FoodStations {
    constructor(){}

    async save(payload){
        try {
            const CreateFoodStations = require('./CreateFoodStations')
            const createFoodStations = new CreateFoodStations()
            return await createFoodStations.exec(payload)
        } catch (error) {
            throw error
        }
    }

    static async get(payload){
        const FindFoodStations = require('./FindFoodStations')
        const findFoodStations = new FindFoodStations()
        return await findFoodStations.exec(payload)
    }
}
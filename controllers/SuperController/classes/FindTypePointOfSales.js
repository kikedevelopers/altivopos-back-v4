module.exports = class FindTypePointOfSales {
    constructor() {
        this.model_typePointOfSales = require('../../../database/models/TypePointOfSales')
    }

    async one() {
        return []
    }

    async all() {
        try {
            const typePointOfSales = await this.model_typePointOfSales.find({}).lean()
            return typePointOfSales
        } catch (error) {
            throw error
        }
    }
}
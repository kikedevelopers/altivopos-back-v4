module.exports = class SavePackaging {
    constructor(){
        this.model_packaging = require('../../../database/models/Packaging')
    }

    async exec(payload){
        try {
            const { name, value, company_id } = (payload || {})
            const result = await this.model_packaging.create({ name, value, company: company_id })
            return result
        } catch (error) {
            throw error
        }
    }

}
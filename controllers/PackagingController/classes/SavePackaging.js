module.exports = class SavePackaging {
    constructor(){
        this.model_packaging = require('../../../database/models/Packaging')
        this.HttpError = require('../../../classes/HttpError')
    }

    async exec(payload){
        try {
            const { name, value, company_id } = (payload || {})
            
            // Validar que no exista otro embalaje con el mismo nombre PARA LA MISMA EMPRESA
            const exist = await this.model_packaging.countDocuments({ 
                name: { $regex: `^${name}$`, $options: "i" },
                company: company_id  // Filtrar por empresa
            })

            if (exist >= 1) {
                throw new this.HttpError(`Ya existe un embalaje llamado ${name}`, 400, "DUPLICATE_RECORD")
            }
            
            const result = await this.model_packaging.create({ name, value, company: company_id })
            return result
        } catch (error) {
            throw error
        }
    }

}
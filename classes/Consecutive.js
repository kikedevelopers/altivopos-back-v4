module.exports = class Consecutive {
    constructor({ mongoose_model }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.model = mongoose_model;
        this.HttpError = require('./HttpError');
        this.company_id = "";
        this.skip = 1
    }

    async assign(company_id){
        try {
            if( this.isValidObjectId(company_id) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
            
            this.company_id = company_id
            
            while( this.skip <= 5 ){
                const consecutive = await this.get()
                const isValid = await this.validateConsecutive(consecutive)
                if( isValid === true ){
                    return consecutive
                }else{
                    this.skip += 1
                }
            }
            throw new this.HttpError('No se pudo asignar el consecutivo, limite de intentos alcanzado.', 500, 'UNFINISHED_OPERATION')
        } catch (error) {
            throw error
        }
    }

    async get(){
        try {
            const company_id = this.company_id
            const skip = this.skip

            const last_record = await this.model.findOne({ company: company_id }).sort({ createdAt: -1 }).select({ consecutive: 1 }).lean()
            const { consecutive } = (last_record || {})
            if( Boolean(consecutive) ){
                return (consecutive + skip)
            }else{
                return 1
            }
        } catch (error) {
            throw error
        }
    }

    async validateConsecutive(consecutive){
        try {
            const company_id = this.company_id
            const itExist = await this.model.findOne({ company: company_id, consecutive }).lean()
            return !Boolean(itExist?._id)
        } catch (error) {
            throw error
        }
    }
}
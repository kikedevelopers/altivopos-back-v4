module.exports = class Consecutive {
    constructor({ mongoose_model, consecutive_field="consecutive", extend_filter={} }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.model = mongoose_model;
        this.HttpError = require('./HttpError');
        this.company_id = "";
        this.skip = 1
        this.consecutive_field = consecutive_field;
        this.extend_filter = extend_filter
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
            const { invoice_type } = this.extend_filter || {}

            const last_record = await this.model.findOne({ company: company_id, ...this.extend_filter }).sort({ 
                ...(["remission", "order"].includes(invoice_type) ? { [`${invoice_type}_number`]: -1 } : { createdAt: -1 })
            }).select({ [this.consecutive_field]: 1 }).lean()

            const data = (last_record || {})
            const consecutive = data[this.consecutive_field]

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
            const itExist = await this.model.findOne({ company: company_id, [this.consecutive_field]: consecutive }).lean()
            return !Boolean(itExist?._id)
        } catch (error) {
            throw error
        }
    }
}
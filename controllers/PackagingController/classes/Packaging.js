module.exports = class Packaging {
    constructor(){
        this.validatePackaging = require('./ValidatePackaging')
    }

    async save(payload){
        try {
            const SavePackaging = require('./SavePackaging')
            const savePackaging = new SavePackaging()
            const validate = new this.validatePackaging()
            const packaging = validate.validateSchema(payload)
            const resp = await savePackaging.exec(packaging)
            return resp
        } catch (error) {
            throw error
        }
    }
}
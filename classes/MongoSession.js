module.exports = class MongoSession {
    constructor(session) {
        this.session = session
    }

    async startTransaction() {
        if( (Boolean((this?.session?.startTransaction)) === true) ){
            return await this.session.startTransaction()
        }else{
            throw new Error("No se pudo iniciar la transacción.")
        }
    }

    async commitTransaction() {
        if( (Boolean((this?.session?.commitTransaction)) === true) ){
            return await this.session.commitTransaction()
        }else{
            return null
        }
    }

    async abortTransaction() {
        if( (Boolean((this?.session?.abortTransaction)) === true) ){
            return await this.session.abortTransaction()
        }else{
            return null
        }
    }

    async endSession() {
        if( (Boolean((this?.session?.endSession)) === true) ){
            return await this.session.endSession()
        }else{
            return null
        }
    }
}
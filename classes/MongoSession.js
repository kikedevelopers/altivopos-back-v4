module.exports = class MongoSession {
    constructor(session, enable_session_usage=true) {
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    async startTransaction() {
        if( this.enable_session_usage === false ) return null

        if( (Boolean((this?.session?.startTransaction)) === true) ){
            return await this.session.startTransaction()
        }else{
            throw new Error("No se pudo iniciar la transacción.")
        }
    }

    async commitTransaction() {
        if( this.enable_session_usage === false ) return null

        if( (Boolean((this?.session?.commitTransaction)) === true) ){
            return await this.session.commitTransaction()
        }else{
            return null
        }
    }

    async abortTransaction() {
        if( this.enable_session_usage === false ) return null

        if( (Boolean((this?.session?.abortTransaction)) === true) ){
            return await this.session.abortTransaction()
        }else{
            return null
        }
    }

    async endSession() {
        if( this.enable_session_usage === false ) return null

        if( (Boolean((this?.session?.endSession)) === true) ){
            return await this.session.endSession()
        }else{
            return null
        }
    }
}
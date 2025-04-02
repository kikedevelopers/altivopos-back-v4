module.exports = class Remission {
    constructor(props){
        const { session, enable_session_usage=true } = (props || {})
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    static async getOne(payload, config){
        const { session } = (config || {})
        const FindRemissions = require('./FindRemissions')
        const findRemissions = new FindRemissions({ session })
        return await findRemissions.one(payload)
    }

}
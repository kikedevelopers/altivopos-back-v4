module.exports = class Quote {
    constructor(props){
        const { session, enable_session_usage=true } = (props || {})
        this.session = session;
        this.enable_session_usage = enable_session_usage;
    }

    async save(payload){
        const SaveQuote = require('./SaveQuote')
        const session = await require('mongoose').startSession()
        const saveQuote = new SaveQuote({ session })
        return await saveQuote.exec(payload)
    }

    static async getOne(payload){
        const FindQuotes = require('./FindQuotes')
        const findQuote = new FindQuotes({})
        return await findQuote.one(payload)
    }

    static async getRetailQuotes(payload){
        const FindQuotes = require('./FindQuotes')
        const findQuote = new FindQuotes({})
        return await findQuote.getRetailQuotes(payload)
    }

    async convertToOrder(payload){
        const ConvertQuoteToOrder = require('./ConvertQuoteToOrder')
        const session = this.session || await require('mongoose').startSession()
        const converter = new ConvertQuoteToOrder({ session })
        return await converter.exec(payload)
    }

    static async getQuote(payload){
        const FindQuotes = require('./FindQuotes')
        const findQuote = new FindQuotes({})
        return await findQuote.one(payload)
    }
}

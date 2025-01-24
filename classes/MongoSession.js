module.exports = class MongoSession {
    constructor() {
        this.session = null
    }

    async startSession() {
        this.session = await require('mongoose').startSession()
    }

    async startTransaction() {
        await this.session.startTransaction()
    }

    async commitTransaction() {
        await this.session.commitTransaction()
    }

    async abortTransaction() {
        await this.session.abortTransaction()
    }

    async endSession() {
        await this.session.endSession()
    }
}
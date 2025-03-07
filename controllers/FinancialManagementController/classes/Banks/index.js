module.exports = class Banks {
    constructor(){}

    #SaveBank = require('./classes/SaveBank')
    #UpdateBank = require('./classes/UpdateBank')
    #FindBanks = require('./classes/FindBanks')

    async save(payload){
        const saveBank = new this.#SaveBank()
        const resp = await saveBank.exec(payload)
        return resp
    }

    async update(payload){
        const updateBank = new this.#UpdateBank()
        const resp = await updateBank.exec(payload)
        return resp
    }

    async find(payload){
        const findBanks = new this.#FindBanks()
        const resp = await findBanks.exec(payload)
        return resp
    }
}
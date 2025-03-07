module.exports = class Pockets {
    constructor(){}

    #SavePocket = require('./classes/SavePocket')
    #UpdatePocket = require('./classes/UpdatePocket')
    #FindPockets = require('./classes/FindPockets')

    async save(payload){
        const savePocket = new this.#SavePocket()
        const resp = await savePocket.exec(payload)
        return resp
    }

    async update(payload){
        const updatePocket = new this.#UpdatePocket()
        const resp = await updatePocket.exec(payload)
        return resp
    }

    async find(payload){
        const findPockets = new this.#FindPockets()
        const resp = await findPockets.exec(payload)
        return resp
    }
}
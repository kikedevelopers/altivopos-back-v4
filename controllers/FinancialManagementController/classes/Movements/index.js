module.exports = class Movements {
    constructor(props){
        const { session } = (props || {})
        this.session = session
    }

    #RegisterMovement = require('./classes/RegisterMovement')
    #mongoose = require('mongoose')

    async newMovement(payload){
        const session = this.session || await this.#mongoose.startSession()
        const isSessionExternal = this.session ? true : false
        const registerMovement = new this.#RegisterMovement({ session, isSessionExternal })
        const resp = await registerMovement.exec(payload)
        return resp
    }

    async registerEmployeeBoxMovement(payload){
        const session = this.session || await this.#mongoose.startSession()
        const isSessionExternal = this.session ? true : false
        const EmployeeBoxMovement = require('./classes/EmployeeBoxMovement')
        const employeeBoxMovement = new EmployeeBoxMovement({ session, isSessionExternal })
        const resp = await employeeBoxMovement.exec(payload)
        return resp
    }

    // async update(payload){
    //     const updateBank = new this.#UpdateBank()
    //     const resp = await updateBank.exec(payload)
    //     return resp
    // }

    // async find(payload){
    //     const findBanks = new this.#FindBanks()
    //     const resp = await findBanks.exec(payload)
    //     return resp
    // }
}
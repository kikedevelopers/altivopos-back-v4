module.exports = class User {
    constructor(){}

    static async getPosUser(payload){
        try {
            const FindUser = require('./FindUser')
            const findUser = new FindUser(payload)
            return await findUser.getPosUser()
        } catch (error) {
            throw error
        }
    }
}
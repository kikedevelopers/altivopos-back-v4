const RegisterAdmin = require("./classes/RegisterAdmin")
const Session = require("./classes/Session")

module.exports = {
    RegisterAdmin: async (payload) => {
        try {
            const registerAdmin = new RegisterAdmin()
            return await registerAdmin.exec(payload)
        } catch (error) {
            throw error
        }
    },
    StartSession: async (payload) => {
        try {
            const session = new Session()
            return await session.login(payload)
        } catch (error) {
            throw error
        }
    },
    EndSession: async (payload) => {
        try {
            const session = new Session()
            return await session.logout(payload)
        } catch (error) {
            throw error
        }
    }
}
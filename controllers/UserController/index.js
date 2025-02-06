const Session = require("./classes/Session")

module.exports = {
    SessionInfo: async (payload) => {
        try {
            const session = new Session()
            const data = await session.data(payload)
            return data
        } catch (error) {
            throw error
        }
    },

}
const Session = require("./classes/Session")

module.exports = {
    SessionInfo: async () => {
        try {
            const session = new Session()
            const data = await session.data({})
            return data
        } catch (error) {
            throw error
        }
    }
}
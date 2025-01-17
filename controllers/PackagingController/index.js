const Packaging = require("./classes/Packaging")

module.exports = {
    SavePackaging: async (payload) => {
        try {
            const packaging = new Packaging()
            return await packaging.save(payload)
        } catch (error) {
            throw error
        }
    }
}
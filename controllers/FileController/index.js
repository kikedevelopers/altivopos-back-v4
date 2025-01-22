const File = require('./classes/File')

module.exports = {
    GetPublicImage: async (payload) => {
        try {
            let resp = null
            const file = new File()
            resp = await file.GetPublicImage(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
}
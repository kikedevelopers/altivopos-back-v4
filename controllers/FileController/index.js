const File = require('./classes/File')

module.exports = {
    GetPublicImage: async (payload) => {
        try {
            const file = new File()
            return await file.GetPublicImage(payload)
        } catch (error) {
            throw error
        }
    },
    
    GetThumbnail: async (payload) => {
        try {
            const file = new File()
            return await file.GetThumbnail(payload)
        } catch (error) {
            throw error
        }
    },
    
    GetImageMetadata: async (payload) => {
        try {
            const file = new File()
            return await file.GetImageMetadata(payload)
        } catch (error) {
            throw error
        }
    }
}
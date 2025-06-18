const Packaging = require("./classes/Packaging")
const GetPackaging = require("./classes/GetPackaging")
const ChangePackaging = require("./classes/ChangePackaging")


module.exports = {
    SavePackaging: async (payload) => {
        try {
            const packaging = new Packaging()
            return await packaging.save(payload)
        } catch (error) {
            throw error
        }
    },
    GetPackaging: async (payload) => {
        try {
            const getPackaging = new GetPackaging()
            return await getPackaging.all(payload)
        } catch (error) {
            throw error
        }
    },
    ChangePackaging: async (payload) => { //Archive/Recover
        try {
            const changePackaging = new ChangePackaging()
            return await changePackaging.exec(payload)
        } catch (error) {
            throw error
        }
    },
}
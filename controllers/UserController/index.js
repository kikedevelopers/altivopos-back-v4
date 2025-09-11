const Session = require("./classes/Session")
const MyInfo = require("./classes/MyInfo")
const EditUser = require("./classes/EditUser")
const ChangePassword = require("./classes/ChangePassword")
const FindUser = require("./classes/FindUser")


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
    MyInfo: async (payload) => {
        try {
            const myInfo = new MyInfo()
            const data = await myInfo.data(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    EditUser: async (payload) => {
        try {
            const editUser = new EditUser()
            const data = await editUser.data(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    ChangePassword: async (payload) => {
        try {
            const changePassword = new ChangePassword()
            const data = await changePassword.data(payload)
            return data
        } catch (error) {
            throw error
        }
    },
    CompanyUsers: async (payload) => {
        try {
            const finder = new FindUser({})
            return await finder.getCompanyUsers(payload)
        } catch (error) {
            throw error
        }
    },

}
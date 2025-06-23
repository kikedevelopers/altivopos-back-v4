

const ChangeRole = require("./classes/ChangeRole");
const GetRoles = require("./classes/GetRoles");
const SaveRole = require("./classes/SaveRole");

module.exports ={
    SaveRole: async (payload) => {
       try {
           const saveRole = new SaveRole();
           return await saveRole.exec(payload);
       } catch (error) {
           throw error;
       }
    },
    GetRole: async (payload) => {
       try {
           const getRole = new GetRoles();
           return await getRole.one(payload);
       } catch (error) {
           throw error;
       }
    },
    GetRoles: async (payload) => {
       try {
           const getRole = new GetRoles();
           return await getRole.all(payload);
       } catch (error) {
           throw error;
       }
    },
    GetRolesPos: async (payload) => { // Obtener roles
        try {
            const getRole = new GetRoles()
            return await getRole.pos(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeRole: async (payload) => {
       try {
           const changeRole = new ChangeRole();
           return await changeRole.exec(payload);
       } catch (error) {
           throw error;
       }
    }
}
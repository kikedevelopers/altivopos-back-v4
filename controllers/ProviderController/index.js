const SaveProvider = require("./classes/SaveProvider")
const GetProvider = require("./classes/GetProvider")


module.exports = {
    SaveProvider: async (payload) => { // Registrar o Actualizar proveedor
        try {
            const saveProvider = new SaveProvider()
            return await saveProvider.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetProviders: async (payload) => { // Obtener un listado de proveedores
        try {
            const getProvider = new GetProvider()
            return await getProvider.all(payload)
        } catch (error) {
            throw error
        }
    },
    GetProvider: async (payload) => { // Obtener un proveedor
        try {
            const getProvider = new GetProvider()
            return await getProvider.one(payload)
        } catch (error) {
            throw error
        }
    },
   
}
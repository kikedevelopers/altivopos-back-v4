const SaveProvider = require("./classes/SaveProvider")
const GetProvider = require("./classes/GetProvider")
const ChangeProviderStatus = require("./classes/ChangeProviderStatus")


module.exports = {
    SaveProvider: async (payload) => { // Registrar o Actualizar proveedor
        try {
            const saveProvider = new SaveProvider()
            return await saveProvider.exec(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeProviderStatus: async (payload) => { // Archivar o Recuperar proveedor
        try {
            const changeProviderStatus = new ChangeProviderStatus()
            return await changeProviderStatus.exec(payload)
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
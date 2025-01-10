const SaveCustomer = require("./classes/SaveCustomer")
const GetCustomer = require("./classes/GetCustomer")

module.exports = {
    SaveCustomer: async (payload) => { // Registrar o Actualizar cliente
        try {
            const saveCustomer = new SaveCustomer()
            return await saveCustomer.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetCustomers: async (payload) => { // Obtener un listado de clientes
        try {
            const getCustomer = new GetCustomer()
            return await getCustomer.all(payload)
        } catch (error) {
            throw error
        }
    },
    GetCustomer: async (payload) => { // Obtener un cliente especifico
        try {
            const getCustomer = new GetCustomer()
            return await getCustomer.one(payload)
        } catch (error) {
            throw error
        }
    },
}
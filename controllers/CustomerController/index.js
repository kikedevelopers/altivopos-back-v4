const SaveCustomer = require("./classes/SaveCustomer")
const GetCustomer = require("./classes/GetCustomer")
const ChangeCustomerStatus = require("./classes/ChangeCustomerStatus")

module.exports = {
    SaveCustomer: async (payload) => { // Registrar o Actualizar cliente
        try {
            const saveCustomer = new SaveCustomer()
            return await saveCustomer.exec(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeCustomerStatus: async (payload) => { // Archivar o Recuperar cliente
        try {
            const changeCustomerStatus = new ChangeCustomerStatus()
            return await changeCustomerStatus.exec(payload)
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
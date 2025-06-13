const SaveEmployees = require('./classes/SaveEmployees')
const GetEmployees = require('./classes/GetEmployees')
const ChangeEmployees = require('./classes/ChangeEmployees')

module.exports = {
    SaveEmployees: async (payload) => { // Registrar o Actualizar empleado
        try {
            const saveEmployees = new SaveEmployees()
            return await saveEmployees.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetEmployees: async (payload) => { // Obtener empleados
        try {
            const getEmployees = new GetEmployees()
            return await getEmployees.all(payload)
        } catch (error) {
            throw error
        }
    },
    GetEmployee: async (payload) => { // Obtener empleado
        try {
            const getEmployee = new GetEmployees()
            return await getEmployee.one(payload)
        } catch (error) {
            throw error
        }
    },
    GetEmployeePos: async (payload) => { // Obtener empleado
        try {
            const getEmployee = new GetEmployees()
            return await getEmployee.pos(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeEmployees: async (payload) => { // Cambiar estado de empleado
        try {
            const changeEmployees = new ChangeEmployees()
            return await changeEmployees.exec(payload)
        } catch (error) {
            throw error
        }
    },
}
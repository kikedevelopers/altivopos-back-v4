const EmployeeBox = require("./classes/EmployeeBox")

module.exports = {
    SaveEmployeeBox: async (payload) => { // Crear/Actualizar caja de empleado
        try {
            if( (Boolean(payload?.box_id) === true) ) return await new EmployeeBox().update(payload)
            return await new EmployeeBox().create(payload)
        } catch (error) {
            throw error
        }
    },
    CreateEmployeeBox: async (payload) => { // Crear nueva caja de empleado
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.create(payload)
        } catch (error) {
            throw error
        }
    },
    GetEmployeeBoxes: async (payload) => { // Obtener cajas de empleados con lógica de permisos
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.getAll(payload)
        } catch (error) {
            throw error
        }
    },
    GetEmployeeBox: async (payload) => { // Obtener caja específica
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.getOne(payload)
        } catch (error) {
            throw error
        }
    },
    UpdateEmployeeBox: async (payload) => { // Actualizar caja
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.update(payload)
        } catch (error) {
            throw error
        }
    },
    ChangeEmployeeBoxStatus: async (payload) => { // Cambiar estado de caja (soft delete)
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.changeStatus(payload)
        } catch (error) {
            throw error
        }
    },
    DeleteEmployeeBox: async (payload) => { // Soft delete caja
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.delete(payload)
        } catch (error) {
            throw error
        }
    },
    AssignEmployeeToBox: async (payload) => { // Asignar empleado a caja
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.assignEmployee(payload)
        } catch (error) {
            throw error
        }
    },
    GetBoxMovements: async (payload) => { // Obtener movimientos de caja
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.getMovements(payload)
        } catch (error) {
            throw error
        }
    },
    GetAllCompaniesBoxes: async (payload) => { // Para usuarios sin empresa
        try {
            const employeeBox = new EmployeeBox()
            return await employeeBox.getAllCompanies(payload)
        } catch (error) {
            throw error
        }
    },
}

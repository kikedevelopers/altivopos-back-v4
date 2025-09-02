module.exports = class EmployeeBox {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
    }

    async create(payload){
        try {
            const CreateEmployeeBox = require('./CreateEmployeeBox')
            const createEmployeeBox = new CreateEmployeeBox()
            const resp = await createEmployeeBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async getAll(payload){
        try {
            const GetEmployeeBoxes = require('./GetEmployeeBoxes')
            const getEmployeeBoxes = new GetEmployeeBoxes()
            const resp = await getEmployeeBoxes.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async getOne(payload){
        try {
            const GetEmployeeBox = require('./GetEmployeeBox')
            const getEmployeeBox = new GetEmployeeBox()
            const resp = await getEmployeeBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async update(payload){
        try {
            const UpdateEmployeeBox = require('./UpdateEmployeeBox')
            const updateEmployeeBox = new UpdateEmployeeBox()
            const resp = await updateEmployeeBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async changeStatus(payload){
        try {
            const DeleteEmployeeBox = require('./DeleteEmployeeBox')
            const deleteEmployeeBox = new DeleteEmployeeBox()
            const resp = await deleteEmployeeBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async delete(payload){
        try {
            const DeleteEmployeeBox = require('./DeleteEmployeeBox')
            const deleteEmployeeBox = new DeleteEmployeeBox()
            const resp = await deleteEmployeeBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async assignEmployee(payload){
        try {
            const AssignEmployeeToBox = require('./AssignEmployeeToBox')
            const assignEmployeeToBox = new AssignEmployeeToBox()
            const resp = await assignEmployeeToBox.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async getMovements(payload){
        try {
            const GetBoxMovements = require('./GetBoxMovements')
            const getBoxMovements = new GetBoxMovements()
            const resp = await getBoxMovements.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    async getAllCompanies(payload){
        try {
            const GetAllCompaniesBoxes = require('./GetAllCompaniesBoxes')
            const getAllCompaniesBoxes = new GetAllCompaniesBoxes()
            const resp = await getAllCompaniesBoxes.exec(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
}

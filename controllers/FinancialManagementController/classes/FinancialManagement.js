
module.exports = class FinancialManagement {
    constructor(){}

    /** BOLSILLOS **/

    static async SavePocket(payload){
        try {
            let resp = null
            const isValidObjectId = require('mongoose').isValidObjectId
            const Pockets = require('./Pockets')

            const { pocket_id } = payload
            const isUpdate = isValidObjectId(pocket_id)
            const pocket = new Pockets()

            if( isUpdate === false ){
                resp = await pocket.save(payload)
            }else{
                resp = await pocket.update(payload)
            }

            return resp
        } catch (error) {
            throw error
        }
    }

    static async findOnePocket(payload){
        try {
            const Pockets = require('./Pockets')
            const pocket = new Pockets()
            const resp = await pocket.find(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    static async findPockets(payload){
        try {
            const Pockets = require('./Pockets')
            const pocket = new Pockets()
            const resp = await pocket.find(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    /** BANCOS **/

    static async SaveBank(payload){
        try {
            let resp = null
            const isValidObjectId = require('mongoose').isValidObjectId
            const Bank = require('./Banks')

            const { bank_id } = payload
            const isUpdate = isValidObjectId(bank_id)
            const bank = new Bank()

            if( isUpdate === false ){
                resp = await bank.save(payload)
            }else{
                resp = await bank.update(payload)
            }

            return resp
        } catch (error) {
            throw error
        }
    }

    static async findOneBank(payload){
        try {
            const Bank = require('./Banks')
            const bank = new Bank()
            const resp = await bank.find(payload)
            return resp
        } catch (error) {
            throw error
        }
    }
    
    static async findBanks(payload){
        try {
            const Banks = require('./Banks')
            const banks = new Banks()
            const resp = await banks.find(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    /** MOVIMIENTOS **/

    static async newMovement(payload){
        try {
            let resp = null
            const Movement = require('./Movements')

            const movement = new Movement()
            resp = await movement.newMovement(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    static async registerEmployeeBoxMovement(payload){
        try {
            let resp = null
            const Movement = require('./Movements')

            const movement = new Movement()
            resp = await movement.registerEmployeeBoxMovement(payload)
            return resp
        } catch (error) {
            throw error
        }
    }

    /** ESTADOS FINANCIEROS **/

    static async getFinancialStatement(payload){
        try {
            const Validation = require('../../../classes/Validation')
            const Company = require('../../../database/models/Company')
            const Pocket = require('../../../database/models/Pocket')
            const Bank = require('../../../database/models/Bank')
            const Users = require('../../../database/models/Users')
            const Employees = require('../../../database/models/Employees')

            const { company_id } = payload
            const company_oid = Validation.oid(company_id, "Company identifier is invalid")

            const company = await Company.findOne({
                _id: company_oid
            })
            .select({ name: 1, balance: 1 })
            .lean()

            if( company ) company.category = "main"

            const pockets = (await Pocket.find({
                company: company_oid,
                isArchived: false
            })
            .select({ name: 1, balance: 1 })
            .lean()).map(pocket => ({...pocket, category: "pocket"}))
            
            const banks = (await Bank.find({ 
                company: company_oid,
                isArchived: false
            })
            .select({ name: 1, balance: 1 })
            .lean()).map(pocket => ({...pocket, category: "bank"}))

            const employee_boxes = (await Employees.find({
                company: company_oid,
                isArchived: false
            })
            .select({ name: 1, last_name: 1, balance: 1 })
            .lean()).map(emp => ({
                _id: emp._id,
                balance: (emp?.balance || 0),
                name: `${emp?.name || ''} ${emp?.last_name || ''}`.trim(),
                category: 'employee_box'
            }))

            const cashiers = (await Users.find({
                company: company_oid,
            })
            .select({ name: 1, last_name: 1,  balance: 1 })
            .lean()).map(pocket => ({
                _id: pocket._id,
                balance: (pocket?.balance || 0),
                name: `${pocket?.name} ${pocket?.last_name}`.trim(),
                category: "cashier"
            }))

            return [
                company,
                ...pockets,
                ...banks,
                ...employee_boxes,
                ...cashiers
            ]
        } catch (error) {
            throw error
        }
    }
}

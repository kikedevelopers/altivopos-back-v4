module.exports = class Super {
    constructor(){}

    static async getAllOwners() {
        try {
            const FindOwners = require('./FindOwners')
            const findOwners = new FindOwners()
            const owners = await findOwners.all()
            return owners
        } catch (error) {
            throw error
        }
    }

    static async getAllTypePointOfSales() {
        try {
            const FindTypePointOfSales = require('./FindTypePointOfSales')
            const findTypePointOfSales = new FindTypePointOfSales()
            const results = await findTypePointOfSales.all()
            return results
        } catch (error) {
            throw error
        }
    }

    static async getConfigCompany({ company_id, include_data }) {
        try {
            const FindCompany = require('./FindCompany')
            const findCompany = new FindCompany({ company_id })
            const results = await findCompany.getConfig({ include_data })
            return results
        } catch (error) {
            throw error
        }
    }

    static async updateTypePointOfSaleCompany({ company_id, ...rest }) {
        try {
            const UpdateCompanySetting = require('./UpdateCompanySetting')
            const updateCompanySetting = new UpdateCompanySetting({ company_id })
            const results = await updateCompanySetting.updatePointOfSaleType({ ...rest })
            return results
        } catch (error) {
            throw error
        }
    }
    
    static async toggleElectronicBillingMode({ company_id, ...rest }) {
        try {
            const UpdateCompanySetting = require('./UpdateCompanySetting')
            const updateCompanySetting = new UpdateCompanySetting({ company_id })
            const results = await updateCompanySetting.toggleElectronicBillingMode({ ...rest })
            return results
        } catch (error) {
            throw error
        }
    }

    static async saveAdminAccount(payload) {
        try {
            const SaveAdminAccount = require('./SaveAdminAccount')
            const saveAdminAccount = new SaveAdminAccount()
            const results = await saveAdminAccount.exec(payload)
            return results
        } catch (error) {
            throw error
        }
    }

}
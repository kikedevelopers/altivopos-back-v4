
module.exports = class Company {
    constructor() {}

    static async find() {}

    static async getConfig({ company_id }) {
        console.log("🚀 ~ Company ~ getConfig ~ company_id:", company_id)
        const FindCompanyInstance = require("./FindCompany");
        const findCompany = new FindCompanyInstance({ company_id });

        return await findCompany.getConfig();
    }

    static async getInfoAndCashFlow(payload){
        const FindCompany = require('./FindCompany')

        try {
            const findCompany = new FindCompany()
            const data = await findCompany.getInfoAndCashFlow(payload)
            return data
        } catch (error) {
            throw error
        }
    }
}
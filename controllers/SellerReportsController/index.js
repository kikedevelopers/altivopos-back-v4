const SellerReports = require('./classes/SellerReports')

module.exports = {
  sellerSalesReport: async (payload) => {
    try {
      return await SellerReports.sellerSalesReport(payload)
    } catch (error) {
      throw error
    }
  },
  listCompanySellers: async (payload) => {
    try {
      return await SellerReports.listCompanySellers(payload)
    } catch (error) {
      throw error
    }
  }
}

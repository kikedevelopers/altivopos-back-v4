const Product = require("./classes/Product")
const ArchiveProduct = require("./classes/ArchiveProduct")
const KardexReport = require("./classes/KardexReport")
const SalesReport = require("./classes/SalesReport")
const ProductWaste = require("./classes/ProductWaste")
const PurchaseHistory = require("./classes/PurchaseHistory")

module.exports = {
    SaveProduct: async (payload) => { // Registrar o Actualizar producto
        try {
            const product = new Product()
            return await product.save(payload)
        } catch (error) {
            throw error
        }
    },
    BulkProductUpload: async (payload) => { // Procesa un archivo con productos
        try {
            const product = new Product()
            return await product.bulkUpload(payload)
        } catch (error) {
            throw error
        }
    },
    GetProduct: async (payload) => { // Obtener un producto
        try {
            const product = new Product()
            return await product.getOne(payload)
        } catch (error) {
            throw error
        }
    },
    GetProducts: async (payload) => { // Obtener todos los productos
        try {
            const product = new Product()
            return await product.getAll(payload)
        } catch (error) {
            throw error
        }
    },
    ToggleProductPosVisibility: async (payload) => {
        try {
            const product = new Product()
            return await product.togglePosVisibility(payload)
        } catch (error) {
            throw error
        }
    },
    ArchiveProduct: async (payload) => { // Borrar un producto
        try {
            const product = new ArchiveProduct()
            return await product.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetProductKardex: async (payload) => { // Informe Kardex por producto
        try {
            const kardex = new KardexReport()
            return await kardex.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetSalesSummary: async (payload) => { // Resumen de ventas agrupado por producto
        try {
            const salesReport = new SalesReport()
            return await salesReport.getSalesSummary(payload)
        } catch (error) {
            throw error
        }
    },
    GetProductSalesDetail: async (payload) => { // Detalle de ventas de un producto
        try {
            const salesReport = new SalesReport()
            return await salesReport.getProductSalesDetail(payload)
        } catch (error) {
            throw error
        }
    },
    RegisterProductWaste: async (payload) => { // Registrar merma de producto
        try {
            return await ProductWaste.registerWaste(payload)
        } catch (error) {
            throw error
        }
    },
    GetWasteReport: async (payload) => { // Obtener reporte de mermas
        try {
            return await ProductWaste.getWasteReport(payload)
        } catch (error) {
            throw error
        }
    },
    GetProductPurchaseHistory: async (payload) => { // Obtener historial de compras de un producto
        try {
            const purchaseHistory = new PurchaseHistory()
            return await purchaseHistory.getProductPurchaseHistory(payload)
        } catch (error) {
            throw error
        }
    },
}
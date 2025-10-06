const Product = require("./classes/Product")
const ArchiveProduct = require("./classes/ArchiveProduct")
const KardexReport = require("./classes/KardexReport")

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
}
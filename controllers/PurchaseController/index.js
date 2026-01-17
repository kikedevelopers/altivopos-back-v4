const SavePurchase = require("./classes/SavePurchase")
const EditPurchase = require("./classes/EditPurchase")
const ChangePurchaseStatus = require("./classes/ChangePurchaseStatus")
const GetPurchase = require("./classes/GetPurchase")
const AddPaymentsPurchase = require("./classes/AddPaymentsPurchase")
const ProcessMultiplePurchasePayments = require("./classes/ProcessMultiplePurchasePayments")


module.exports = {
    SavePurchase: async (payload) => { // Registrar compra
        try {
            const session = await require('mongoose').startSession()
            const savePurchase = new SavePurchase({ session })
            return await savePurchase.exec(payload)
        } catch (error) {
            throw error
        }
    },
    EditPurchase: async (payload) => { // Editar compra
        try {
            const session = await require('mongoose').startSession()
            const editPurchase = new EditPurchase({ session })
            return await editPurchase.exec(payload)
        } catch (error) {
            throw error
        }
    },
    ChangePurchaseStatus: async (payload) => { // Cambiar el estado de una compra
        try {
            const changePurchaseStatus = new ChangePurchaseStatus()
            return await changePurchaseStatus.exec(payload)
        } catch (error) {
            throw error;
        }
    },
    AddPaymentsPurchase: async (payload) => { // Registrar abonos a una compra
        try {
            const session = await require('mongoose').startSession()
            const addPaymentsPurchase = new AddPaymentsPurchase({ session })
            return await addPaymentsPurchase.addPaymentToPurchase(payload)
        } catch (error) {
            throw error;
        }
    },
    GetPurchases: async (payload) => { // Obtener un listado de compras
        try {
            const getPurchase = new GetPurchase();
            return await getPurchase.all(payload);
        } catch (error) {
            throw error
        }
    },
    GetPurchase: async (payload) => { // Obtener compra
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.one(payload)
        } catch (error) {
            throw error
        }
    },
    GetProviders: async (payload) => { // Obtener un listado de proveedores
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.providers(payload)
        } catch (error) {
            throw error
        }
    },
    GetProviderDayReteFuenteSummary: async (payload) => {
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.providerDayReteFuenteSummary(payload)
        } catch (error) {
            throw error
        }
    },
    GetProductsByPurchase: async (payload) => { // Obtener un listado de productos
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.productsByPurchase(payload)
        } catch (error) {
            throw error
        }
    },
    GetPockets: async (payload) => { // Obtener un listado de bolsillos
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.pocketPurchase(payload)
        } catch (error) {
            throw error
        }
    },
    GetCompanyPockets: async (payload) => { // Obtener un listado de bolsillos
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.companyPocket(payload)
        } catch (error) {
            throw error
        }
    },
    GetPaymentMethods: async (payload) => { // Obtener un listado de métodos de pago
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.paymentMethods(payload)
        } catch (error) {
            throw error
        }
    },
    GetPurchaseReport: async (payload) => { // Obtener un listado de compras
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.purchaseReport(payload)
        } catch (error) {
            throw error
        }
    },
    ProcessMultiplePurchasePayments: async (payload) => { // Procesar pagos para múltiples facturas con bulkWrite
        try {
            const session = await require('mongoose').startSession()
            const processPayments = new ProcessMultiplePurchasePayments({ session })
            return await processPayments.processPurchasePayments(payload)
        } catch (error) {
            throw error
        }
    }
}
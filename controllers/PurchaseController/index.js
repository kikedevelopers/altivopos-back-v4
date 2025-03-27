const SavePurchase = require("./classes/SavePurchase")
const ChangePurchaseStatus = require("./classes/ChangePurchaseStatus")
const GetPurchase = require("./classes/GetPurchase")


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
    ChangePurchaseStatus: async (payload) => { // Cambiar el estado de una compra
        try {
            const changePurchaseStatus = new ChangePurchaseStatus()
            return await changePurchaseStatus.exec(payload)
        } catch (error) {
            throw error
        }
    },
    GetPurchases: async (payload) => { // Obtener un listado de compras
        try {
            const getPurchase = new GetPurchase()
            return await getPurchase.all(payload)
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
    }
}

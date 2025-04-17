const emit = require("../emit");
const PurchaseModel = require('../../database/models/Purchases');




module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`


    socket.on('get_purchase_reports', async (payload) => {
        const GetPurchase = require("../../controllers/PurchaseController/classes/GetPurchase");
        try {
            // Crear una instancia de la clase GetPurchase
            const purchaseInstance = new GetPurchase();
            // Llamar al método purchaseReport en la instancia
            const reports = await purchaseInstance.purchaseReport({ ...payload, company_id: COMPANY_ID })
            socket.emit("purchase_reports", reports);
        } catch (error) {
            console.log(error)
        }
    })
}
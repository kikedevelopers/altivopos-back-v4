const emit = require("../emit");
const Pocket = require('../../database/models/Pocket');
const Movement = require('../../database/models/Movement');

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {})
    
    const COMPANY_ID = (locals?.company?._id || null)
    const ROOM_NAME = `${COMPANY_ID}`
    // const USER_ID = (locals?.user?._id || null)

    const pocket_stream = Pocket.watch([], { fullDocument: 'updateLookup' });
    const movement_stream = Movement.watch([], { fullDocument: 'updateLookup' });

    socket.on('financial_management:get_company_capital_data', async () => {
        try {
            const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");
            const financial_statement = await FinancialManagement.getFinancialStatement({
                company_id: COMPANY_ID
            })

            socket.emit('financial_management:send_financial_statement', financial_statement)
        } catch (error) {
            console.log("financial_management:get_company_capital_data ->", error)
        }
    })

    // socket.on('pocket:get_one_pocket', async (data) => {
    //     try {
    //         const Validation = require("../../classes/Validation");
    //         const { pocket_id, include_movements=false } = (data || {})
    //         const pocket_oid = Validation.oid(pocket_id, "Pocket identifier is invalid")

    //         const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");
    //         const pocket = await FinancialManagement.findOnePocket({
    //             company_id: COMPANY_ID,
    //             pocket_id: pocket_oid,
    //             include_movements,
    //         })

    //         socket.emit('pocket:send_a_pocket', pocket)

    //     } catch (error) {
    //         console.log("pocket:get_one_pocket ->", error)
    //     }
    // })

    // Streams Events
    // pocket_stream.on('change', async (change) => {
    //     try {
    //         const isValidObjectId = require('mongoose').isValidObjectId
    //         const { fullDocument, operationType } = (change || {})
    //         if( ["insert", "update"].includes(operationType) ){
    //             const { company } = (fullDocument || {})

    //             if( (isValidObjectId(company) === true) ){
    //                 io.to(ROOM_NAME).emit('pocket:update_pockets_data', {
    //                     code: "POCKET_DATA_UPDATED",
    //                     message: "Actualizar información."
    //                 })
    //             }
    //         }
    //     } catch (error) {
    //         throw error
    //     }
    // })
    
    // movement_stream.on('change', async (change) => {
    //     try {
    //         const isValidObjectId = require('mongoose').isValidObjectId
    //         const { fullDocument, operationType } = (change || {})
    //         if( ["insert", "update"].includes(operationType) ){
    //             const { company } = (fullDocument || {})

    //             if( (isValidObjectId(company) === true) ){
    //                 io.to(ROOM_NAME).emit('pocket:update_pockets_data', {
    //                     code: "POCKET_DATA_UPDATED",
    //                     message: "Actualizar información."
    //                 })
    //             }
    //         }
    //     } catch (error) {
    //         throw error
    //     }
    // })

}
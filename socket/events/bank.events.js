const emit = require("../emit");
const Bank = require('../../database/models/Bank');
const Movement = require('../../database/models/Movement');

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {})
    
    const COMPANY_ID = (locals?.company?._id || null)
    const ROOM_NAME = `${COMPANY_ID}`
    // const USER_ID = (locals?.user?._id || null)

    const bank_stream = Bank.watch([], { fullDocument: 'updateLookup' });
    const movement_stream = Movement.watch([], { fullDocument: 'updateLookup' });

    socket.on('bank:get_banks', async () => {
        try {
            const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");

            const banks = await FinancialManagement.findBanks({
                company_id: COMPANY_ID
            })

            socket.emit('bank:send_banks', banks)

        } catch (error) {
            console.log("bank:get_banks ->", error)
        }
    })

    socket.on('bank:get_one_bank', async (data) => {
        try {
            const Validation = require("../../classes/Validation");
            const { bank_id, include_movements=false, ...rest } = (data || {})
            const bank_oid = Validation.oid(bank_id, "Bank identifier is invalid")

            const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");

            const bank = await FinancialManagement.findOneBank({
                company_id: COMPANY_ID,
                bank_id: bank_oid,
                include_movements,
                ...rest,
            })

            socket.emit('bank:send_a_bank', bank)

        } catch (error) {
            console.log("bank:get_one_bank ->", error)
        }
    })

    // Streams Events
    /* bank_stream.on('change', async (change) => {
        try {
            const isValidObjectId = require('mongoose').isValidObjectId
            const { fullDocument, operationType } = (change || {})
            if( ["insert", "update"].includes(operationType) ){
                const { company } = (fullDocument || {})

                if( (isValidObjectId(company) === true) ){
                    io.to(ROOM_NAME).emit('bank:update_banks_data', {
                        code: "BANK_DATA_UPDATED",
                        message: "Actualizar información."
                    })
                }
            }
        } catch (error) {
            throw error
        }
    }) */

    /* movement_stream.on('change', async (change) => {
        try {
            const isValidObjectId = require('mongoose').isValidObjectId
            const { fullDocument, operationType } = (change || {})
            if( ["insert", "update"].includes(operationType) ){
                const { company } = (fullDocument || {})

                if( (isValidObjectId(company) === true) ){
                    io.to(ROOM_NAME).emit('bank:update_banks_data', {
                        code: "BANK_DATA_UPDATED",
                        message: "Actualizar información."
                    })
                }
            }
        } catch (error) {
            throw error
        }
    }) */

}
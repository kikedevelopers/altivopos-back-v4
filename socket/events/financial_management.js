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

    socket.on('financial_management:get_main_cash', async (payload) => {
        try {
            const Company = require('../../controllers/CompanyController/classes/Company');
            const data = await Company.getInfoAndCashFlow({ company_id: COMPANY_ID, ...(payload || {}) })
            socket.emit('financial_management:send_main_cash', data)
        } catch (error) {
            console.log("financial_management:get_main_cash ->", error)
        }
    })

    // Streams Events
    
    /* movement_stream.on('change', async (change) => {
        try {
            const isValidObjectId = require('mongoose').isValidObjectId
            const { fullDocument, operationType } = (change || {})
            if( ["insert", "update"].includes(operationType) ){
                const { company } = (fullDocument || {})

                if( (isValidObjectId(company) === true) ){
                    io.to(ROOM_NAME).emit('financial_management:update_company_movements_data', {
                        code: "COMPANY_MOVEMENTS_UPDATED",
                        message: "Actualizar información."
                    })
                }
            }
        } catch (error) {
            throw error
        }
    }) */

}
const emit = require("../emit");
const MongoStreams = require('../streams/MongoStreams');
const isValidObjectId = require('mongoose').isValidObjectId;

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {})
    
    const COMPANY_ID = (locals?.company?._id || null)
    const ROOM_NAME = `${COMPANY_ID}`
    // const USER_ID = (locals?.user?._id || null)

    // Nota: No necesitamos obtener los streams directamente aquí
    // ya que el patrón Singleton se encarga de su gestión internamente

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

    // Registrar listeners para los streams usando el patrón Singleton
    if (COMPANY_ID && isValidObjectId(COMPANY_ID)) {
        
        
        // Definir el listener para el stream de movimientos
        const movementListener = async (change) => {
            try {
                const { fullDocument, operationType, documentKey } = (change || {})

                
                if (["insert", "update", "replace"].includes(operationType) && fullDocument) {
                    const { company } = fullDocument;
                    
                    if (company && company.toString() === COMPANY_ID.toString()) {
                        io.to(ROOM_NAME).emit('financial_management:update_company_movements_data', {
                            code: "COMPANY_MOVEMENTS_UPDATED",
                            message: "Actualizar información."
                        });
                    }
                }
            } catch (error) {
                console.error("[financial_management] Error en financial management listener:", error);
            }
        };
        
        // Registrar el listener en el Singleton con manejo de errores
        try {
            MongoStreams.registerMovementListener(COMPANY_ID, 'financial_management', movementListener);
            
            // Limpiar listeners cuando el socket se desconecta
            socket.on('disconnect', () => {
                MongoStreams.removeMovementListener(COMPANY_ID, 'financial_management');
            });
        } catch (error) {
            console.error(`[financial_management] Error al registrar listener:`, error);
        }
    }

}
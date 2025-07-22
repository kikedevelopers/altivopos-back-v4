const emit = require("../emit");
const MongoStreams = require('../streams/MongoStreams');
const isValidObjectId = require('mongoose').isValidObjectId;
const Bank = require('../../database/models/Bank');
const Movement = require('../../database/models/Movement');

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {})
    
    const COMPANY_ID = (locals?.company?._id || null)
    const ROOM_NAME = `${COMPANY_ID}`
    // const USER_ID = (locals?.user?._id || null)

    // Nota: No necesitamos obtener los streams directamente aquí
    // ya que el patrón Singleton se encarga de su gestión internamente
    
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

    // Registrar listeners para los streams usando el patrón Singleton
    if (COMPANY_ID && isValidObjectId(COMPANY_ID)) {
        
        // Registrar listener para el stream de Bank
        const bankListener = async (change) => {
            try {
                const { fullDocument, operationType, documentKey } = (change || {})
                
                if (["insert", "update"].includes(operationType)) {
                    const { company } = (fullDocument || {})
                    
                    if (company && company.toString() === COMPANY_ID.toString()) {
                        io.to(ROOM_NAME).emit('bank:update_banks_data', {
                            code: "BANK_DATA_UPDATED",
                            message: "Actualizar información."
                        })
                        io.to(ROOM_NAME).emit('bank:update_banks_data', {
                            code: "BANK_DATA_UPDATED",
                            message: "Actualizar información."
                        })
                    }
                }
            } catch (error) {
                console.error("Error en bank listener:", error)
            }
        };
        
        // Registrar listener para el stream de movimientos
        const movementListener = async (change) => {
            try {
                const { fullDocument, operationType, documentKey } = (change || {})
                
                if (["insert", "update"].includes(operationType)) {
                    const { company } = (fullDocument || {})
                    
                    if (company && company.toString() === COMPANY_ID.toString()) {
                        io.to(ROOM_NAME).emit('bank:update_banks_data', {
                            code: "BANK_DATA_UPDATED",
                            message: "Actualizar información."
                        })
                        io.to(ROOM_NAME).emit('bank:update_banks_data', {
                            code: "BANK_DATA_UPDATED",
                            message: "Actualizar información."
                        })
                    }
                }
            } catch (error) {
                console.error("Error en bank movement listener:", error)
            }
        };
        
        // Registrar los listeners en el Singleton
        try {
            MongoStreams.registerBankListener(COMPANY_ID, 'bank', bankListener);
            MongoStreams.registerMovementListener(COMPANY_ID, 'bank', movementListener);
        } catch (error) {
            console.error(`[bank.events] Error al registrar listeners:`, error);
        }
        
        // Limpiar listeners cuando el socket se desconecta
        socket.on('disconnect', () => {
            MongoStreams.removeBankListener(COMPANY_ID, 'bank');
            MongoStreams.removeMovementListener(COMPANY_ID, 'bank');
        });
    }

}
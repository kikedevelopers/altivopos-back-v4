const emit = require("../emit");
const MongoStreams = require('../streams/MongoStreams');

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {});
    
    const COMPANY_ID = (locals?.company?._id || null);
    const ROOM_NAME = `${COMPANY_ID}`;
    // const USER_ID = (locals?.user?._id || null)

    // Nota: No necesitamos obtener los streams directamente aquí
    // ya que el patrón Singleton se encarga de su gestión internamente
    
    // Registrar listeners para la compañía actual usando el Singleton
    if (COMPANY_ID) {
        console.log(`[pocket.events] Registrando listeners para compañía ${COMPANY_ID}`);
        
        // Definir los listeners
        const pocketListener = (change) => {
            try {
                const isValidObjectId = require('mongoose').isValidObjectId;
                const { fullDocument, operationType, documentKey } = (change || {});
                
                if (["insert", "update", "replace"].includes(operationType) && fullDocument) {
                    const { company } = fullDocument;
                    
                    if (isValidObjectId(company)) {
                        
                        if (company.toString() === COMPANY_ID.toString()) {
                            io.to(ROOM_NAME).emit('pocket:update_pockets_data', {
                                code: "POCKET_DATA_UPDATED",
                                message: "Actualizar información."
                            });
                        }
                    }
                }
            } catch (error) {
                console.error("[pocket.events] Error en pocket listener:", error);
            }
        };
        
        const movementListener = (change) => {
            try {
                const isValidObjectId = require('mongoose').isValidObjectId;
                const { fullDocument, operationType, documentKey } = (change || {});
              
                if (["insert", "update", "replace"].includes(operationType) && fullDocument) {
                    const { company } = fullDocument;
                    
                    if (isValidObjectId(company)) {
                        if (company.toString() === COMPANY_ID.toString()) {
                            io.to(ROOM_NAME).emit('pocket:update_pockets_data', {
                                code: "POCKET_DATA_UPDATED",
                                message: "Actualizar información."
                            });
                        }
                    }
                }
            } catch (error) {
                console.error("[pocket.events] Error en movement listener:", error);
            }
        };
        
        // Registrar los listeners con manejo de errores
        try {
            MongoStreams.registerPocketListener(COMPANY_ID, 'pocket', pocketListener);
            MongoStreams.registerMovementListener(COMPANY_ID, 'pocket', movementListener);
            
            // Limpiar listeners cuando el socket se desconecta
            socket.on('disconnect', () => {
                MongoStreams.removePocketListener(COMPANY_ID, 'pocket');
                MongoStreams.removeMovementListener(COMPANY_ID, 'pocket');
            });
        } catch (error) {
            console.error(`[pocket.events] Error al registrar listeners:`, error);
        }
    }

    socket.on('pocket:get_pockets', async () => {
        try {
            const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");
            const pockets = await FinancialManagement.findPockets({
                company_id: COMPANY_ID
            });

            socket.emit('pocket:send_pockets', pockets);
        } catch (error) {
            console.log("pocket:get_pockets ->", error);
        }
    });

    socket.on('pocket:get_one_pocket', async (data) => {
        try {
            const Validation = require("../../classes/Validation");
            const { pocket_id, include_movements=false, ...rest } = (data || {});
            const pocket_oid = Validation.oid(pocket_id, "Pocket identifier is invalid");

            const FinancialManagement = require("../../controllers/FinancialManagementController/classes/FinancialManagement");
            const pocket = await FinancialManagement.findOnePocket({
                company_id: COMPANY_ID,
                pocket_id: pocket_oid,
                include_movements,
                ...rest,
            });

            socket.emit('pocket:send_a_pocket', pocket);
        } catch (error) {
            console.log("pocket:get_one_pocket ->", error);
        }
    });

    // Limpiar recursos al desconectar el socket
    socket.on('disconnect', () => {
        // Eliminar los listeners registrados para esta compañía
        if (COMPANY_ID) {
            MongoStreams.removePocketListener(COMPANY_ID, 'pocket');
            MongoStreams.removeMovementListener(COMPANY_ID, 'pocket');
        }
        
        console.log(`Socket pocket desconectado: ${socket.id}`);
    });
};
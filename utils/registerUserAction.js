const { getInstance: getActiveUsersTracker } = require('../classes/ActiveUsersTracker');

/**
 * Helper para registrar acciones de usuario desde cualquier parte del backend
 * @param {Object} params - Parámetros de la acción
 * @param {string} params.company_id - ID de la compañía
 * @param {string} params.user_id - ID del usuario
 * @param {string} params.action_type - Tipo de acción
 * @param {Object} params.action_details - Detalles adicionales de la acción
 */
async function registerUserAction({ company_id, user_id, action_type, action_details = {} }) {
    try {
        const tracker = getActiveUsersTracker();
        
        // Intentar registrar en el tracker si el usuario está activo
        const companyUsers = tracker.activeUsers.get(company_id);
        let userSocketId = null;
        
        if (companyUsers) {
            // Buscar el socket del usuario
            for (const [socket_id, userData] of companyUsers.entries()) {
                if (userData.user_id === user_id) {
                    userSocketId = socket_id;
                    break;
                }
            }
        }

        if (userSocketId) {
            // Usuario activo: registrar a través del tracker (memoria + BD)
            await tracker.registerAction({
                company_id,
                socket_id: userSocketId,
                action_type,
                action_details,
                save_to_db: true
            });
            console.log(`[registerUserAction] Acción ${action_type} registrada en tracker para usuario ${user_id}`);
        } else {
            // Usuario no activo: guardar directamente en MongoDB
            console.log(`[registerUserAction] Usuario ${user_id} no está activo, guardando directamente en BD`);
            
            const UserActivity = require('../database/models/UserActivity');
            const Users = require('../database/models/Users');
            
            // Obtener nombre del usuario
            const user = await Users.findById(user_id).select('name last_name').lean();
            const user_name = user ? `${user.name} ${user.last_name}`.trim() : 'Usuario desconocido';
            
            await UserActivity.create({
                company: company_id,
                user: user_id,
                user_name,
                action_type,
                action_details
            });
            
            console.log(`[registerUserAction] Acción ${action_type} guardada en BD para usuario ${user_id}`);
        }
    } catch (error) {
        console.error('[registerUserAction] Error:', error);
    }
}

module.exports = registerUserAction;
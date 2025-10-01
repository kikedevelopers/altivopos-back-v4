/**
 * Clase para rastrear usuarios activos y sus acciones en tiempo real
 * Mantiene un registro en memoria de usuarios conectados por compañía
 */
class ActiveUsersTracker {
    constructor() {
        // Estructura: { company_id: { socket_id: { user_data, last_activity, actions } } }
        this.activeUsers = new Map();

        // Estructura: { company_id: [ { action, user, timestamp } ] }
        this.recentActions = new Map();

        // Límite de acciones recientes por compañía
        this.MAX_RECENT_ACTIONS = 50;
    }

    /**
     * Registra un usuario como activo cuando se conecta
     */
    addUser({ company_id, socket_id, user_data }) {
        if (!company_id || !socket_id || !user_data) {
            console.warn('[ActiveUsersTracker] Datos incompletos para agregar usuario');
            return;
        }

        // Inicializar compañía si no existe
        if (!this.activeUsers.has(company_id)) {
            this.activeUsers.set(company_id, new Map());
        }

        const companyUsers = this.activeUsers.get(company_id);

        // Registrar usuario con información completa
        companyUsers.set(socket_id, {
            user_id: user_data._id,
            name: user_data.name,
            last_name: user_data.last_name,
            full_name: user_data.full_name,
            user_type: user_data.user_type,
            is_employee: user_data.is_employee,
            connected_at: new Date().toISOString(),
            last_activity: new Date().toISOString(),
            actions_count: 0,
            role: user_data.role || null,
            permissions: user_data.permissions || []
        });

        console.log(`[ActiveUsersTracker] Usuario ${user_data.full_name} conectado en compañía ${company_id}`);
    }

    /**
     * Elimina un usuario cuando se desconecta
     */
    removeUser({ company_id, socket_id }) {
        if (!company_id || !socket_id) return;

        const companyUsers = this.activeUsers.get(company_id);
        if (companyUsers) {
            const userData = companyUsers.get(socket_id);
            companyUsers.delete(socket_id);

            // Limpiar compañía si no quedan usuarios
            if (companyUsers.size === 0) {
                this.activeUsers.delete(company_id);
            }

            if (userData) {
                console.log(`[ActiveUsersTracker] Usuario ${userData.full_name} desconectado de compañía ${company_id}`);
            }
        }
    }

    /**
     * Registra una acción realizada por un usuario
     */
    async registerAction({ company_id, socket_id, action_type, action_details = {}, save_to_db = true }) {
        if (!company_id || !socket_id || !action_type) return;

        const companyUsers = this.activeUsers.get(company_id);
        if (!companyUsers) return;

        const userData = companyUsers.get(socket_id);
        if (!userData) return;

        // Actualizar última actividad y contador
        userData.last_activity = new Date().toISOString();
        userData.actions_count += 1;

        // Registrar acción reciente en memoria
        if (!this.recentActions.has(company_id)) {
            this.recentActions.set(company_id, []);
        }

        const actions = this.recentActions.get(company_id);
        const timestamp = new Date().toISOString();

        actions.unshift({
            action_type,
            action_details,
            user: {
                user_id: userData.user_id,
                full_name: userData.full_name,
                user_type: userData.user_type
            },
            timestamp
        });

        // Mantener solo las últimas N acciones
        if (actions.length > this.MAX_RECENT_ACTIONS) {
            actions.pop();
        }

        console.log(`[ActiveUsersTracker] Acción registrada: ${action_type} por ${userData.full_name}`);

        // Guardar en MongoDB si está habilitado
        if (save_to_db) {
            try {
                const UserActivity = require('../database/models/UserActivity');
                await UserActivity.create({
                    company: company_id,
                    user: userData.user_id,
                    user_name: userData.full_name,
                    action_type,
                    action_details
                });
                console.log(`[ActiveUsersTracker] Acción guardada en BD: ${action_type}`);
            } catch (error) {
                console.error('[ActiveUsersTracker] Error al guardar acción en BD:', error);
            }
        }
    }

    /**
     * Obtiene la lista de usuarios activos de una compañía
     */
    getActiveUsers(company_id) {
        const companyUsers = this.activeUsers.get(company_id);
        if (!companyUsers) return [];

        return Array.from(companyUsers.values()).map(user => ({
            _id: user.user_id, // Agregar _id para compatibilidad con DataGrid
            id: user.user_id,
            user_id: user.user_id,
            full_name: user.full_name,
            user_type: user.user_type,
            is_employee: user.is_employee,
            connected_at: user.connected_at,
            last_activity: user.last_activity,
            actions_count: user.actions_count,
            role: user.role
        }));
    }



    /**
     * Obtiene las acciones recientes de una compañía
     */
    getRecentActions(company_id, limit = 20) {
        const actions = this.recentActions.get(company_id);
        if (!actions) return [];

        return actions.slice(0, limit).map((action, index) => ({
            _id: `${action.timestamp}-${index}`, // Agregar _id único
            ...action
        }));
    }

    /**
     * Obtiene estadísticas de usuarios activos por compañía
     */
    getStats(company_id) {
        const users = this.getActiveUsers(company_id);
        const actions = this.getRecentActions(company_id);

        return {
            total_active_users: users.length,
            users_by_type: {
                admin: users.filter(u => u.user_type === 'admin').length,
                user: users.filter(u => u.user_type === 'user').length,
                super: users.filter(u => u.user_type === 'super').length,
            },
            employees: users.filter(u => u.is_employee).length,
            total_actions: users.reduce((sum, u) => sum + u.actions_count, 0),
            recent_actions_count: actions.length
        };
    }

    /**
     * Limpia usuarios inactivos (sin actividad en los últimos X minutos)
     */
    cleanInactiveUsers(inactivityMinutes = 30) {
        const now = new Date();
        let cleanedCount = 0;

        this.activeUsers.forEach((companyUsers, company_id) => {
            const socketsToRemove = [];

            companyUsers.forEach((userData, socket_id) => {
                const lastActivity = new Date(userData.last_activity);
                const minutesInactive = (now - lastActivity) / (1000 * 60);

                if (minutesInactive > inactivityMinutes) {
                    socketsToRemove.push(socket_id);
                }
            });

            socketsToRemove.forEach(socket_id => {
                companyUsers.delete(socket_id);
                cleanedCount++;
            });

            // Limpiar compañía si no quedan usuarios
            if (companyUsers.size === 0) {
                this.activeUsers.delete(company_id);
            }
        });

        if (cleanedCount > 0) {
            console.log(`[ActiveUsersTracker] Limpiados ${cleanedCount} usuarios inactivos`);
        }

        return cleanedCount;
    }

    /**
     * Obtiene todos los usuarios activos del sistema (todas las compañías)
     */
    getAllActiveUsers() {
        const allUsers = [];

        this.activeUsers.forEach((companyUsers, company_id) => {
            companyUsers.forEach((userData) => {
                allUsers.push({
                    company_id,
                    ...userData
                });
            });
        });

        return allUsers;
    }
}

// Singleton para mantener una única instancia
let instance = null;

module.exports = {
    getInstance: () => {
        if (!instance) {
            instance = new ActiveUsersTracker();
        }
        return instance;
    }
};
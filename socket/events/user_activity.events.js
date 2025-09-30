const emit = require("../emit");
const { getInstance: getActiveUsersTracker } = require("../../classes/ActiveUsersTracker");

module.exports = ({ socket, io, user_type }) => {
    const locals = (socket?.locals || {});
    const COMPANY_ID = (locals?.company?._id || null);
    const ROOM_NAME = `${COMPANY_ID}`;
    const tracker = getActiveUsersTracker();

    // Registrar usuario al conectarse
    if (COMPANY_ID && locals.user) {
        tracker.addUser({
            company_id: COMPANY_ID,
            socket_id: socket.id,
            user_data: {
                ...locals.user,
                role: locals.role,
                permissions: locals.permissions
            }
        });

        // Emitir lista actualizada de usuarios activos a todos en la sala
        emitActiveUsers();
    }

    /**
     * Función auxiliar para emitir usuarios activos
     */
    function emitActiveUsers() {
        const activeUsers = tracker.getActiveUsers(COMPANY_ID);
        const stats = tracker.getStats(COMPANY_ID);

        emit({
            io,
            room_name: ROOM_NAME,
            user_type,
            event_name: 'user_activity:active_users',
            payload: {
                users: activeUsers,
                stats
            }
        });
    }

    /**
     * Función auxiliar para emitir acciones recientes
     */
    function emitRecentActions(limit = 20) {
        const recentActions = tracker.getRecentActions(COMPANY_ID, limit);

        emit({
            io,
            room_name: ROOM_NAME,
            user_type,
            event_name: 'user_activity:recent_actions',
            payload: recentActions
        });
    }

    // Evento: Obtener usuarios activos
    socket.on('user_activity:get_active_users', () => {
        try {
            const activeUsers = tracker.getActiveUsers(COMPANY_ID);
            const stats = tracker.getStats(COMPANY_ID);

            socket.emit('user_activity:active_users', {
                users: activeUsers,
                stats
            });
        } catch (error) {
            console.error('[user_activity] Error al obtener usuarios activos:', error);
            socket.emit('user_activity:error', {
                message: 'Error al obtener usuarios activos'
            });
        }
    });

    // Evento: Obtener acciones recientes
    socket.on('user_activity:get_recent_actions', (payload) => {
        try {
            const { limit = 20 } = (payload || {});
            const recentActions = tracker.getRecentActions(COMPANY_ID, limit);

            socket.emit('user_activity:recent_actions', recentActions);
        } catch (error) {
            console.error('[user_activity] Error al obtener acciones recientes:', error);
            socket.emit('user_activity:error', {
                message: 'Error al obtener acciones recientes'
            });
        }
    });

    // Evento: Registrar una acción del usuario
    socket.on('user_activity:register_action', (payload) => {
        try {
            const { action_type, action_details = {} } = (payload || {});

            if (!action_type) {
                console.warn('[user_activity] Tipo de acción no especificado');
                return;
            }

            tracker.registerAction({
                company_id: COMPANY_ID,
                socket_id: socket.id,
                action_type,
                action_details
            });

            // Emitir acciones actualizadas a todos en la sala
            emitRecentActions();

            // También actualizar usuarios activos (por el contador de acciones)
            emitActiveUsers();

        } catch (error) {
            console.error('[user_activity] Error al registrar acción:', error);
        }
    });

    // Evento: Obtener estadísticas
    socket.on('user_activity:get_stats', () => {
        try {
            const stats = tracker.getStats(COMPANY_ID);
            socket.emit('user_activity:stats', stats);
        } catch (error) {
            console.error('[user_activity] Error al obtener estadísticas:', error);
            socket.emit('user_activity:error', {
                message: 'Error al obtener estadísticas'
            });
        }
    });

    // Al desconectar, eliminar usuario y notificar
    socket.on('disconnect', () => {
        if (COMPANY_ID) {
            tracker.removeUser({
                company_id: COMPANY_ID,
                socket_id: socket.id
            });

            // Emitir lista actualizada de usuarios activos
            emitActiveUsers();
        }

        console.log(`[user_activity] Socket desconectado: ${socket.id}`);
    });
};
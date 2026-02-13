const sessionEvents = require("./events/session.events");
const posEvents = require("./events/pos.events");
const pocketEvents = require("./events/pocket.events");
const bankEvents = require("./events/bank.events");
const financialManagementEvents = require("./events/financial_management");
const posRetailsEvents = require("./events/pos_retails.events");
const saleReportsEvents = require("./events/sale_reports");
const creditNoteReportsEvents = require("./events/credit_note_reports");
const purchaseReportsEvents = require("./events/purchase_reports");
const userActivityEvents = require("./events/user_activity.events");

module.exports = (io) => {
    /** Init Middleware */
    io.use(async (socket, next) => {
        const Token = require("../utils/Token");
        const Session = require("../controllers/UserController/classes/Session");
        const HttpError = require("../classes/HttpError");
        const { attachEmployeeRole } = require('../middlewares/AccessControl')
        try {
            const token = socket.handshake.auth.token || socket.handshake.headers?.token;

            const payload = await Token.verify(token)
            if (!payload) next(new HttpError('El token no es valido.', 401, 'UNAUTHORIZED'))
            const { user_id, is_employee, user_type } = (payload || {})
            if (!user_id) next(new HttpError('No se encontró el identificador del usuario.', 401, 'UNAUTHORIZED'))
            const session = new Session()
            const user = await session.data({ user_id })
            if (!user) next(new HttpError('No se encontró el usuario.', 401, 'UNAUTHORIZED'))

            const { name, last_name, _id, company } = (user || {})
            socket.locals = {}
            socket.locals.user = { name, last_name, full_name: [name, last_name].filter(Boolean).join(' '), _id, user_type: user_type || 'development', is_employee: Boolean(is_employee) }
            socket.locals.company = { name: company.name, _id: company._id, apidian_token: (company?.apidian_token) }

            // Adjuntar rol si el usuario es empleado (para permitir validación de permisos en eventos)
            // Reusamos la firma del middleware con un pequeño adaptador
            const fakeReq = { locals: socket.locals }
            await attachEmployeeRole(fakeReq, {}, () => { })
            // Tras adjuntar, sincronizamos en socket.locals
            socket.locals.role = fakeReq.locals.role
            socket.locals.role_privileges = fakeReq.locals.role_privileges
            socket.locals.permissions = fakeReq.locals.permissions
            next();

        } catch (error) {
            next(error)
        }

    });
    /** End Middleware */


    /** Init Connection */
    io.on('connection', (socket) => {
        const company_id = socket.locals.company._id
        const { user_type } = (socket?.locals?.user || {})

        socket.join(`${company_id}`)
        console.log(`Nuevo cliente conectado ${socket.id}, en la sala ${company_id} tipo - ${user_type}`);

        // Inicializar los streams de MongoDB antes de registrar los eventos
        try {
            const MongoStreams = require('./streams/MongoStreams');
            console.log(`[socket/index] Inicializando streams para cliente ${socket.id}`);
            // Forzar la inicialización de los streams antes de registrar los eventos
            MongoStreams.getPocketStream();
            MongoStreams.getMovementStream();
            MongoStreams.getBankStream();
            console.log(`[socket/index] Streams inicializados correctamente para cliente ${socket.id}`);
        } catch (error) {
            console.error(`[socket/index] Error al inicializar streams:`, error);
        }

        sessionEvents({ io, socket, user_type }) // Eventos de la session del usuario.
        posEvents({ io, socket, user_type }) // Eventos del punto de venta.
        posRetailsEvents({ io, socket, user_type }) // Eventos del punto de venta retail.
        financialManagementEvents({ io, socket, user_type }) // Eventos de la gestión financiera.
        pocketEvents({ io, socket, user_type }) // Eventos de los bolsillos.
        bankEvents({ io, socket, user_type }) // Eventos de los bancos.
        saleReportsEvents({ io, socket, user_type }) // Eventos sobre reportes
        creditNoteReportsEvents({ io, socket, user_type }) // Eventos sobre reportes de notas de crédito
        purchaseReportsEvents({ io, socket, user_type }) // Eventos sobre reportes de compras
        userActivityEvents({ io, socket, user_type }) // Eventos de actividad del usuario.


        socket.on('disconnect', () => {
            console.log(`Cliente desconectado: ${socket.id}`);
        });
    });
    io.on('error', (err) => {
        console.log(`--`, err);
    });
    /** End Connection */
};

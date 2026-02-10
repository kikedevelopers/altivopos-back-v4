const emit = require("../emit");
const InvoiceModel = require('../../database/models/Invoices');
const Redis = require('../../classes/Redis');

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`
    const USER_ID = socket_context?.user?._id
    const ROLE_PRIVILEGES = socket_context?.role_privileges
    const PERMISSIONS = socket_context?.permissions

    const hasPermission = (permission) => {
        try {
            if (ROLE_PRIVILEGES === 'all') return true
            if (PERMISSIONS && typeof PERMISSIONS.has === 'function') return PERMISSIONS.has(permission)
            return false
        } catch (_) {
            return false
        }
    }

    const canSeeAllOrders = () => {
        const isEmployee = Boolean(socket_context?.user?.is_employee)
        if (!isEmployee && (user_type === 'super' || user_type === 'admin' || user_type === 'development')) return true
        return hasPermission('see_all_order_list')
    }

    const canSeeAllRemissions = () => {
        const isEmployee = Boolean(socket_context?.user?.is_employee)
        if (!isEmployee && (user_type === 'super' || user_type === 'admin' || user_type === 'development')) return true
        return hasPermission('see_all_remission_list')
    }

    const canSeeAllQuotes = () => {
        const isEmployee = Boolean(socket_context?.user?.is_employee)
        if (!isEmployee && (user_type === 'super' || user_type === 'admin' || user_type === 'development')) return true
        return hasPermission('see_all_quote_list')
    }
    
    // Función para obtener órdenes del día actual
    const getRetailOrders = async (companyId, options = {}) => {
        const { userId, includeAll = false } = (options || {})
        const query = {
            company: companyId,
            invoice_type: "order",
            isArchived: false,
            balance: { $gt: 0 }
        }

        if (!includeAll && userId) {
            query['created_by._id'] = userId
        }

        return await InvoiceModel.find({
            ...query
        })
        .populate({
            path: "customer",
            select: { name: 1 }
        })
        .populate({
            path: "branch",
            select: { name: 1 }
        })
        .populate({
            path: "table",
            select: { name: 1, _id: 1 }
        })
        .sort({ createdAt: -1 })
        .select({ invoice_type: 1, order_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1, isArchived: 1, branch: 1 })
        .lean()
    };

    // Función para obtener remisiones del día actual
    const getRetailRemissions = async (companyId, options = {}) => {
        const { userId, includeAll = false } = (options || {})
        const dayjs = require("dayjs");
        const InvoicePaymentModel = require('../../database/models/InvoicePayments');
        const init_date = dayjs().startOf("day").toDate()
        const end_date = dayjs().endOf("day").toDate()

        // Primero obtener IDs de facturas pagadas hoy (para ventas en efectivo)
        const paymentsToday = await InvoicePaymentModel.find({
            company: companyId,
            isArchived: false,
            createdAt: {
                $gte: init_date,
                $lte: end_date,
            }
        }).select({ invoice_id: 1, createdAt: 1 }).lean()

        const paidInvoiceIds = paymentsToday.map(p => p.invoice_id)
        
        // Crear mapa de invoice_id -> fecha de primer pago
        const paymentDateMap = {}
        paymentsToday.forEach(payment => {
            const invoiceId = String(payment.invoice_id)
            if (!paymentDateMap[invoiceId] || new Date(payment.createdAt) < new Date(paymentDateMap[invoiceId])) {
                paymentDateMap[invoiceId] = payment.createdAt
            }
        })

        // Query para ventas a crédito creadas hoy O ventas en efectivo pagadas hoy
        const query = {
            company: companyId,
            invoice_type: "remission",
            $or: [
                {
                    // Ventas a crédito: usar createdAt de la factura
                    'credit_info.is_credit': true,
                    createdAt: {
                        $gte: init_date,
                        $lte: end_date,
                    }
                },
                {
                    // Ventas en efectivo: usar IDs de facturas con pagos hoy
                    $or: [
                        { 'credit_info.is_credit': false },
                        { 'credit_info.is_credit': { $exists: false } }
                    ],
                    _id: { $in: paidInvoiceIds }
                }
            ]
        }

        if (!includeAll && userId) {
            query['created_by._id'] = userId
        }

        let remissions = await InvoiceModel.find({
            ...query
        })
        .populate({
            path: "customer",
            select: { name: 1 }
        })
        .populate({
            path: "branch",
            select: { name: 1 }
        })
        .populate({
            path: "table",
            select: { name: 1, _id: 1 }
        })
        .select({ invoice_type: 1, electronic_document: 1, remission_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1, updatedAt: 1, credit_info: 1, isArchived: 1, branch: 1 })
        .lean()

        // Agregar fecha de pago a cada remisión
        remissions = remissions.map(remission => {
            const invoiceId = String(remission._id)
            const paymentDate = paymentDateMap[invoiceId]
            return {
                ...remission,
                payment_date: paymentDate || null
            }
        })

        // Ordenar por la fecha correspondiente según el tipo de venta
        remissions = remissions.sort((a, b) => {
            const dateA = a?.credit_info?.is_credit ? new Date(a.createdAt) : new Date(a.payment_date || a.updatedAt)
            const dateB = b?.credit_info?.is_credit ? new Date(b.createdAt) : new Date(b.payment_date || b.updatedAt)
            return dateB - dateA // Orden descendente (más reciente primero)
        })

        return remissions
    };

    // Función para obtener cotizaciones de retail
    const getRetailQuotes = async (companyId, options = {}) => {
        const { userId, includeAll = false } = (options || {})
        const query = {
            company: companyId,
            invoice_type: "quote",
            isArchived: false,
        }

        if (!includeAll && userId) {
            query['created_by._id'] = userId
        }

        return await InvoiceModel.find({
            ...query
        })
        .populate({
            path: "customer",
            select: { name: 1 }
        })
        .populate({
            path: "branch",
            select: { name: 1 }
        })
        .populate({
            path: "table",
            select: { name: 1, _id: 1 }
        })
        .sort({ createdAt: -1 })
        .select({ invoice_type: 1, quote_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1, isArchived: 1, branch: 1 })
        .lean()
    };
    
    // Nota: Ya no necesitamos emitir pos:update_invoice_data porque ahora enviamos directamente los datos actualizados
    
    console.log(`Socket retail inicializado para compañía ${COMPANY_ID}, socket ${socket.id}`);

    // Evento para solicitar órdenes de retail
    const handleGetOrders = async () => {
        try {
            const orders = await getRetailOrders(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllOrders() });
            socket.emit("retail_order_list", orders);
            console.log(`Enviadas ${orders.length} órdenes retail al socket ${socket.id}`);
        } catch (error) {
            console.error('Error al solicitar órdenes retail:', error);
            socket.emit("retail_order_list", []);
        }
    };

    socket.on('get_order_list', handleGetOrders);
    socket.on('pos:get_orders', handleGetOrders);

    // Evento para solicitar remisiones de retail
    const handleGetRemissions = async () => {
        try {
            const remissions = await getRetailRemissions(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllRemissions() });
            socket.emit("retail_remission_list", remissions);
            console.log(`Enviadas ${remissions.length} remisiones retail al socket ${socket.id}`);
        } catch (error) {
            console.error('Error al solicitar remisiones retail:', error);
            socket.emit("retail_remission_list", []);
        }
    };

    socket.on('get_remission_list', handleGetRemissions);
    socket.on('pos:get_remissions', handleGetRemissions);

    // Evento para solicitar cotizaciones de retail
    const handleGetQuotes = async () => {
        try {
            const quotes = await getRetailQuotes(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllQuotes() });
            socket.emit("retail_quote_list", quotes);
            console.log(`Enviadas ${quotes.length} cotizaciones retail al socket ${socket.id}`);
        } catch (error) {
            console.error('Error al solicitar cotizaciones retail:', error);
            socket.emit("retail_quote_list", []);
        }
    };

    socket.on('get_quote_list', handleGetQuotes);
    socket.on('pos:get_quotes', handleGetQuotes);

    // Eventos para guardar órdenes de retail
    socket.on('pos:save_retail_order', async (payload) => {
        try {
            if (!payload || !COMPANY_ID) {
                socket.emit('pos:retail_order_saved', { 
                    success: false, 
                    message: 'Datos de orden inválidos o compañía no identificada' 
                });
                return;
            }
            
            // Importar la clase Order para manejar la lógica de guardar
            const Order = require('../../controllers/InvoicingController/Retail/classes/Order');
            
            // Instanciar la clase Order y luego llamar al método save
            const order = new Order();
            const result = await order.save(payload);
            
            // Limpiar caché Redis para forzar recarga de datos frescos
            await Redis.del(`${COMPANY_ID}:pos_retail_orders`);
            console.log(`Caché eliminado: ${COMPANY_ID}:pos_retail_orders para obtener órdenes actualizadas`);
            
            // Actualizar lista sólo para el socket solicitante (cada usuario puede ver un subconjunto distinto)
            const updatedOrders = await getRetailOrders(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllOrders() });
            socket.emit("retail_order_list", updatedOrders);
            // Pedir a los demás clientes que refresquen su propia lista
            io.to(COMPANY_ROOM_NAME).emit("re_request_data", { code: "UPDATE_ORDER_LIST" });
            
            // Responder al cliente que realizó la acción
            socket.emit('pos:retail_order_saved', { 
                success: true, 
                message: 'Orden guardada correctamente',
                order: result
            });
            
        } catch (error) {
            console.error('Error al guardar orden retail:', error);
            socket.emit('pos:retail_order_saved', { 
                success: false, 
                message: error.message || 'Error al guardar la orden' 
            });
        }
    });
    
    // Eventos para cerrar órdenes de retail
    socket.on('pos:close_retail_order', async (payload) => {
        try {
            if (!payload || !COMPANY_ID) {
                socket.emit('pos:retail_order_closed', { 
                    success: false, 
                    message: 'Datos de orden inválidos o compañía no identificada' 
                });
                return;
            }
            
            // Importar la clase Order para manejar la lógica de cerrar
            const Order = require('../../controllers/InvoicingController/Retail/classes/Order');
            
            // Instanciar la clase Order y luego llamar al método closeOrder
            const order = new Order();
            const result = await order.closeOrder(payload, { REDIS_KEY_ORDER_DATA: `${COMPANY_ID}:pos_retail_orders` });
            
            // Limpiar caché Redis para forzar recarga de datos frescos
            await Redis.del(`${COMPANY_ID}:pos_retail_orders`);
            console.log(`Caché eliminado: ${COMPANY_ID}:pos_retail_orders para obtener órdenes actualizadas`);
            
            // Actualizar lista sólo para el socket solicitante (cada usuario puede ver un subconjunto distinto)
            const updatedOrders = await getRetailOrders(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllOrders() });
            socket.emit("retail_order_list", updatedOrders);
            // Pedir a los demás clientes que refresquen su propia lista
            io.to(COMPANY_ROOM_NAME).emit("re_request_data", { code: "UPDATE_ORDER_LIST" });
            
            // Responder al cliente que realizó la acción
            socket.emit('pos:retail_order_closed', { 
                success: true, 
                message: 'Orden cerrada correctamente',
                order: result
            });
            
        } catch (error) {
            console.error('Error al cerrar orden retail:', error);
            socket.emit('pos:retail_order_closed', { 
                success: false, 
                message: error.message || 'Error al cerrar la orden' 
            });
        }
    });
    
    // Eventos para guardar remisiones de retail
    socket.on('pos:save_retail_remission', async (payload) => {
        try {
            if (!payload || !COMPANY_ID) {
                socket.emit('pos:retail_remission_saved', { 
                    success: false, 
                    message: 'Datos de remisión inválidos o compañía no identificada' 
                });
                return;
            }
            
            // Importar la clase Remission para manejar la lógica de guardar
            const Remission = require('../../controllers/InvoicingController/Retail/classes/Remission');
            
            // Instanciar la clase Remission y luego llamar al método save
            const remission = new Remission();
            const result = await remission.save(payload);
            
            // Limpiar caché Redis para forzar recarga de datos frescos
            await Redis.del(`${COMPANY_ID}:pos_remissions`);
            console.log(`Caché eliminado: ${COMPANY_ID}:pos_remissions para obtener remisiones actualizadas`);
            
            // Actualizar lista sólo para el socket solicitante (cada usuario puede ver un subconjunto distinto)
            const updatedRemissions = await getRetailRemissions(COMPANY_ID, { userId: USER_ID, includeAll: canSeeAllRemissions() });
            socket.emit("retail_remission_list", updatedRemissions);
            // Pedir a los demás clientes que refresquen su propia lista
            io.to(COMPANY_ROOM_NAME).emit("re_request_data", { code: "UPDATE_REMISSION_LIST" });
            
            // Responder al cliente que realizó la acción
            socket.emit('pos:retail_remission_saved', { 
                success: true, 
                message: 'Remisión guardada correctamente',
                remission: result
            });
            
        } catch (error) {
            console.error('Error al guardar remisión retail:', error);
            socket.emit('pos:retail_remission_saved', { 
                success: false, 
                message: error.message || 'Error al guardar la remisión' 
            });
        }
    });

    // Limpiar recursos al desconectar el socket
    socket.on('disconnect', () => {
        console.log(`Socket retail desconectado: ${socket.id}`);
    });
}
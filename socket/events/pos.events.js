const emit = require("../emit");
const TablesModel = require('../../database/models/Tables');
const InvoiceModel = require('../../database/models/Invoices');
const Redis = require('../../classes/Redis');
const registerUserAction = require('../../utils/registerUserAction');

module.exports = ({ socket, io, user_type }) => {


    socket.on('pos_initial_data', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        try {
            const Product = require("../../controllers/ProductController/classes/Product");
            const Customer = require("../../controllers/CustomerController/classes/Customer");

            const room_name = `${COMPANY_ID}`

            /** init get products */
            const product = new Product()
            const products = await product.pos({ company_id: COMPANY_ID })
            /** end get products */

            /** init get customers */
            const customer = new Customer()
            const customers = await customer.pos({ company_id: COMPANY_ID })
            /** end get customer */

            emit({
                io,
                room_name,
                user_type,
                event_name: 'emit:pos_initial_data',
                payload: {
                    products: (products || []),
                    customers: (customers || []),
                },
            })

        } catch (error) {
            throw error
        }
    })

    socket.on('get_company_config', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        try {
            const room_name = `${COMPANY_ID}`
            const Company = require("../../controllers/CompanyController/classes/Company");
            const company_config = await Company.getConfig({ company_id: COMPANY_ID })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'company_config',
                payload: company_config,
            })
        } catch (err) {
            throw err
        }
    })

    socket.on('get_pos_user', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        try {
            const { user } = (socket?.locals || {})
            const room_name = `${COMPANY_ID}`

            const User = require("../../controllers/UserController/classes/User");
            const pos_user = await User.getPosUser({ user_id: (user?._id), company_id: COMPANY_ID })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos_user',
                payload: pos_user,
            })
        } catch (err) {
            throw err
        }
    })

    socket.on('get_point_of_sale_products', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Product = require("../../controllers/ProductController/classes/Product");
        try {
            const product = new Product()
            const products = await product.pos({
                company_id: COMPANY_ID,
            })
            socket.emit('point_of_sale_products', products)
        } catch (err) {
            throw err
        }
    })

    socket.on('get_point_of_sale_customers', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Customer = require("../../database/models/Customer");
        try {
            const customers = await Customer.find({
                company: COMPANY_ID,
                isArchived: false,
            })
                .sort({ createdAt: -1 })
                .select({ name: 1, address: 1 })
                .lean()

            socket.emit('point_of_sale_customers', customers)
        } catch (err) {
            throw err
        }
    })

    // Restaurantes

    socket.on('get_pos_tables', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
        try {
            const room_name = `${COMPANY_ID}`

            // Obtener las mesas actualizadas
            const tables = await Tables.getPos({ company_id: COMPANY_ID })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos_tables',
                payload: tables,
            })
        } catch (err) {
            console.error('Error en get_pos_tables:', err);
            throw err
        }
    })

    socket.on('get_pos_categories', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Category = require("../../controllers/CategoryController/classes/Category");
        try {
            const room_name = `${COMPANY_ID}`
            const categories = await new Category().getPos({ company_id: COMPANY_ID })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos_categories',
                payload: categories,
            })

        } catch (err) {
            throw err
        }
    })

    socket.on('get_products_by_category', async (payload) => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Product = require("../../controllers/ProductController/classes/Product");
        const isValidObjectId = require('mongoose').isValidObjectId
        try {
            const { category_id, name } = (payload || {})
            const run_query = [
                (isValidObjectId(category_id) === true),
                ((name || "").trim() !== "")
            ].some((condition) => condition === true)
            if (run_query) {
                const products = await new Product().pos({ company_id: COMPANY_ID, category_id, name })
                socket.emit('products_by_category', products)
            } else {
                socket.emit('products_by_category', [])
            }
        } catch (err) {
            console.log(err)
        }
    })

    socket.on('get_additional_products', async (payload) => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        const Product = require("../../controllers/ProductController/classes/Product");
        try {
            const product = new Product()
            const all = await product.getAll({
                company_id: COMPANY_ID,
                ...payload,
            })
            socket.emit('additional_products', all)
        } catch (err) {
            console.log(err)
        }
    })


    socket.on('pos:occupy_table', async (payload) => {

        const isValidObjectId = require('mongoose').isValidObjectId

        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const { table_id } = (payload || {})

            if ((isValidObjectId(table_id) === true)) {
                await TablesModel.updateOne({ _id: table_id, company: company_id }, { $set: { state: "busy" } })

                // Limpiar caché de mesas y emitir mesas actualizadas
                const cacheKey = `${company_id}:pos_tables`
                await Redis.delete(cacheKey)
                try {
                    const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
                    const tables = await Tables.getPos({ company_id })
                    emit({
                        io,
                        room_name: `${company_id}`,
                        user_type,
                        event_name: 'pos_tables',
                        payload: tables,
                    })
                } catch (e) {
                    console.error('Error emitiendo pos_tables tras ocupar mesa:', e)
                }
            }

        } catch (err) {
            console.log(err)
        }
    })

    socket.on('pos:clear_table', async (payload) => {
        const isValidObjectId = require('mongoose').isValidObjectId

        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const { table_id } = (payload || {})

            if ((isValidObjectId(table_id) === true)) {
                await TablesModel.updateOne({ _id: table_id, company: company_id }, { $set: { state: "free" } })

                // Limpiar caché de mesas y emitir mesas actualizadas
                const cacheKey = `${company_id}:pos_tables`
                await Redis.delete(cacheKey)
                try {
                    const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
                    const tables = await Tables.getPos({ company_id })
                    emit({
                        io,
                        room_name: `${company_id}`,
                        user_type,
                        event_name: 'pos_tables',
                        payload: tables,
                    })
                } catch (e) {
                    console.error('Error emitiendo pos_tables tras liberar mesa:', e)
                }
            }

        } catch (err) {
            console.log(err)
        }
    })

    socket.on('pos:get_orders', async () => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id

        const Order = require("../../controllers/InvoicingController/Restaurant/classes/Order");
        try {
            // Eliminar caché de órdenes para forzar una recarga fresca
            const cacheKey = `${COMPANY_ID}:pos_orders`
            await Redis.delete(cacheKey)
            console.log(`Caché eliminado: ${cacheKey} para obtener órdenes actualizadas`)

            const orders = await Order.getRestaurantOrders({ company_id: COMPANY_ID })

            // Responder solo al socket solicitante para evitar loop infinito
            socket.emit('pos:send_orders', orders)
            console.log(`Enviadas ${orders.length} órdenes al socket ${socket.id}`)
        } catch (err) {
            console.error('Error en pos:get_orders:', err)
            throw err
        }
    })

    socket.on('pos:get_remissions', async () => {
        const Remission = require("../../controllers/InvoicingController/Restaurant/classes/Remission");
        try {
            const { user, company } = (socket?.locals || {})
            const COMPANY_ID = (company?._id || "")
            const user_id = (user?._id || "")

            // Eliminar caché de remisiones para forzar una recarga fresca
            const cacheKey = `${COMPANY_ID}:pos_remissions`
            await Redis.delete(cacheKey)
            console.log(`Caché eliminado: ${cacheKey} para obtener remisiones actualizadas`)

            const remissions = await Remission.restaurantUserSales({ company_id: COMPANY_ID, user_id })

            // Responder solo al socket solicitante para evitar loop infinito
            socket.emit('pos:send_remissions', remissions)
            console.log(`Enviadas ${remissions.length} remisiones al socket ${socket.id}`)
        } catch (err) {
            console.error('Error en pos:get_remissions:', err);
            throw err
        }
    })

    // Función para emitir actualizaciones de facturas y órdenes
    const emitInvoiceUpdate = (company_id) => {
        const socket_context = (socket?.locals || {})
        const COMPANY_ID = (company_id || socket_context?.company?._id)
        try {
            emit({
                io,
                room_name: `${COMPANY_ID}`,
                user_type,
                event_name: 'pos:update_invoice_data',
                payload: {
                    code: "INVOICE_DATA_UPDATED",
                    message: "Actualizar listas."
                },
            });
            console.log(`Emitido evento pos:update_invoice_data para compañía ${company_id}`);
        } catch (error) {
            console.error('Error al emitir actualización de facturas:', error);
        }
    };

    // Eventos para órdenes de Restaurant
    socket.on('pos:save_restaurant_order', async (payload) => {
        const socket_context = (socket?.locals || {})
        const COMPANY_ID = socket_context?.company?._id
        const USER_ID = socket_context?.user?._id;
        try {
            const Order = require("../../controllers/InvoicingController/Restaurant/classes/Order");
            const order = new Order();
            const result = await order.save(payload);


            // Registrar acción
            await registerUserAction({
                company_id: COMPANY_ID,
                user_id: USER_ID,
                action_type: 'create_order',
                action_details: {
                    order_id: result._id,
                    table_id: payload.table_id,
                    total: result.total
                }
            });

            // Eliminar caché de órdenes para forzar una recarga fresca
            const cacheKey = `${COMPANY_ID}:pos_orders`;
            await Redis.delete(cacheKey);
            console.log(`Caché eliminado: ${cacheKey} después de guardar orden`);

            // Emitir mesas actualizadas con nuevos montos
            try {
                const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
                const tables = await Tables.getPos({ company_id: COMPANY_ID });
                emit({ io, room_name: `${COMPANY_ID}`, user_type, event_name: 'pos_tables', payload: tables });
            } catch (e) {
                console.error('Error emitiendo pos_tables tras guardar orden:', e);
            }

            // Emitir actualización para que todos los clientes soliciten datos actualizados
            emitInvoiceUpdate(COMPANY_ID);

            socket.emit('pos:restaurant_order_saved', { success: true, order: result });
        } catch (error) {
            console.error('Error en pos:save_restaurant_order:', error);
            socket.emit('pos:restaurant_order_saved', { success: false, error: error.message });
        }
    });

    socket.on('pos:close_restaurant_order', async (payload) => {
        const socket_context = (socket?.locals || {})
        const COMPANY_ID = socket_context?.company?._id
        const USER_ID = socket_context?.user?._id;
        try {
            const Order = require("../../controllers/InvoicingController/Restaurant/classes/Order");
            const order = new Order();
            const result = await order.closeOrder(payload, { REDIS_KEY_ORDER_DATA: `${COMPANY_ID}:pos_orders` });

            // Registrar acción
            await registerUserAction({
                company_id: COMPANY_ID,
                user_id: USER_ID,
                action_type: 'close_order',
                action_details: {
                    order_id: result._id,
                    table_id: payload.table_id,
                    total: result.total
                }
            });

            // Eliminar caché de órdenes para forzar una recarga fresca
            const cacheKey = `${COMPANY_ID}:pos_orders`;
            await Redis.delete(cacheKey);
            console.log(`Caché eliminado: ${cacheKey} después de cerrar orden`);

            // Emitir mesas actualizadas con nuevos montos
            try {
                const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
                const tables = await Tables.getPos({ company_id: COMPANY_ID });
                emit({ io, room_name: `${COMPANY_ID}`, user_type, event_name: 'pos_tables', payload: tables });
            } catch (e) {
                console.error('Error emitiendo pos_tables tras cerrar orden:', e);
            }

            // Emitir actualización para que todos los clientes soliciten datos actualizados
            emitInvoiceUpdate(COMPANY_ID);

            socket.emit('pos:restaurant_order_closed', { success: true, order: result });
        } catch (error) {
            console.error('Error en pos:close_restaurant_order:', error);
            socket.emit('pos:restaurant_order_closed', { success: false, error: error.message });
        }
    });

    // Los eventos para órdenes de Retail se han movido al archivo pos_retails.events.js

    // Eventos para remisiones de Restaurant
    socket.on('pos:save_restaurant_remission', async (payload) => {
        const socket_context = (socket?.locals || {})

        const COMPANY_ID = socket_context?.company?._id
        try {
            const Remission = require("../../controllers/InvoicingController/Restaurant/classes/Remission");
            const remission = new Remission();
            const result = await remission.save(payload);

            // Eliminar caché de remisiones para forzar una recarga fresca
            const cacheKey = `${COMPANY_ID}:pos_remissions`;
            await Redis.delete(cacheKey);
            console.log(`Caché eliminado: ${cacheKey} después de guardar remisión`);

            // Emitir actualización para que todos los clientes soliciten datos actualizados
            emitInvoiceUpdate(COMPANY_ID);

            socket.emit('pos:restaurant_remission_saved', { success: true, remission: result });
        } catch (error) {
            console.error('Error en pos:save_restaurant_remission:', error);
            socket.emit('pos:restaurant_remission_saved', { success: false, error: error.message });
        }
    });

    // Cerrar socket al desconectar
    socket.on('disconnect', () => {
        console.log(`Socket ${socket.id} desconectado`);
    });

}; // Cierre del módulo exportado
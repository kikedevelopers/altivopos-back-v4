const emit = require("../emit");
const TablesModel = require('../../database/models/Tables');
const InvoiceModel = require('../../database/models/Invoices');
const Redis = require('../../classes/Redis');
const debounce = require('../debounce');

// Mapas para almacenar funciones debounced por compañía
const debouncedTableEmits = new Map();
const debouncedInvoiceEmits = new Map();

// Mapa para agrupar eventos de cambio por compañía
const invoiceStreamEvents = new Map();

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})

    const COMPANY_ID = socket_context?.company?._id

    // Filtrar streams por compañía para reducir la carga
    let table_stream = null;
    let invoice_stream = null;

    /*   if (COMPANY_ID) {
          table_stream = TablesModel.watch([
              { $match: { 'fullDocument.company': COMPANY_ID } }
          ], { fullDocument: 'updateLookup' });
          
          invoice_stream = InvoiceModel.watch([
              { $match: { 'fullDocument.company': COMPANY_ID } }
          ], { fullDocument: 'updateLookup' });
          
          console.log(`Streams inicializados para compañía ${COMPANY_ID}, socket ${socket.id}`);
      } */

    socket.on('pos_initial_data', async () => {
        try {
            const Product = require("../../controllers/ProductController/classes/Product");
            const Customer = require("../../controllers/CustomerController/classes/Customer");

            const { company } = (socket?.locals || {})
            const room_name = `${company?._id}`

            /** init get products */
            const product = new Product()
            const products = await product.pos({ company_id: (company?._id) })
            /** end get products */

            /** init get customers */
            const customer = new Customer()
            const customers = await customer.pos({ company_id: (company?._id) })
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
        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const room_name = `${company_id}`
            const Company = require("../../controllers/CompanyController/classes/Company");
            const company_config = await Company.getConfig({ company_id })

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
        try {
            const { user, company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const room_name = `${company_id}`

            const User = require("../../controllers/UserController/classes/User");
            const pos_user = await User.getPosUser({ user_id: (user?._id), company_id: (company?._id) })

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
        const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const room_name = `${company_id}`

            const tables = await Tables.getPos({ company_id })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos_tables',
                payload: tables,
            })
        } catch (err) {
            throw err
        }
    })

    socket.on('get_pos_categories', async () => {
        const Category = require("../../controllers/CategoryController/classes/Category");
        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const room_name = `${company_id}`
            const categories = await new Category().getPos({ company_id })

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
        const Product = require("../../controllers/ProductController/classes/Product");
        const isValidObjectId = require('mongoose').isValidObjectId
        try {
            const { category_id, name } = (payload || {})
            const run_query = [
                (isValidObjectId(category_id) === true),
                ((name || "").trim() !== "")
            ].some((condition) => condition === true)
            if (run_query) {
                const { company } = (socket?.locals || {})
                const company_id = (company?._id || "")
                const products = await new Product().pos({ company_id, category_id, name })
                socket.emit('products_by_category', products)
            } else {
                socket.emit('products_by_category', [])
            }
        } catch (err) {
            console.log(err)
        }
    })

    socket.on('get_additional_products', async (payload) => {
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
            }

            // Eliminar caché de mesas para forzar una recarga fresca
            const cacheKey = `${company_id}:pos_tables`
            await Redis.delete(cacheKey)
            console.log(`Caché eliminado: ${cacheKey} después de ocupar mesa ${table_id}`)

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
            }

            // Eliminar caché de mesas para forzar una recarga fresca
            const cacheKey = `${company_id}:pos_tables`
            await Redis.delete(cacheKey)
            console.log(`Caché eliminado: ${cacheKey} después de liberar mesa ${table_id}`)

        } catch (err) {
            console.log(err)
        }
    })

    socket.on('pos:get_orders', async () => {
        const Order = require("../../controllers/InvoicingController/Restaurant/classes/Order");
        try {
            const { company } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const room_name = `${company_id}`

            const orders = await Order.getRestaurantOrders({ company_id })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos:send_orders',
                payload: orders,
            })
        } catch (err) {
            throw err
        }
    })

    socket.on('pos:get_remissions', async () => {
        const Remission = require("../../controllers/InvoicingController/Restaurant/classes/Remission");
        try {
            const { company, user } = (socket?.locals || {})
            const company_id = (company?._id || "")
            const user_id = (user?._id || "")
            const room_name = `${company_id}`

            const remissions = await Remission.restaurantUserSales({ company_id, user_id })

            emit({
                io,
                room_name,
                user_type,
                event_name: 'pos:send_remissions',
                payload: remissions,
            })
        } catch (err) {
            console.error('Error en pos:get_remissions:', err);
            throw err
        }
    })

    // Streams Events
    const debounce = require('../debounce');
    const { getDebouncedStreamHandler } = require('../streamDebounce');

    // Crear mapas para almacenar las funciones debounced por compañía
    const debouncedTableEmits = new Map();
    const debouncedInvoiceEmits = new Map();

    // Función para obtener o crear una función debounced para las mesas de una compañía
    const getDebouncedTableEmit = (company) => {
        if (!debouncedTableEmits.has(company)) {
            debouncedTableEmits.set(company, debounce(async (company) => {
                try {
                    const Tables = require("../../controllers/InvoicingController/Restaurant/classes/Tables");
                    const tables = await Tables.getPos({ company_id: company });

                    emit({
                        io,
                        room_name: `${company}`,
                        user_type,
                        event_name: 'pos_tables',
                        payload: tables,
                    });
                    console.log(`Debounced emit pos_tables para compañía ${company}`);
                } catch (error) {
                    console.error('Error al obtener mesas para debounce:', error);
                }
            }, 2000)); // Aumentado a 2000ms para reducir la frecuencia de emisiones
        }
        return debouncedTableEmits.get(company);
    };

    // Función para obtener o crear una función debounced para facturas de una compañía
    const getDebouncedInvoiceEmit = (company) => {
        if (!debouncedInvoiceEmits.has(company)) {
            debouncedInvoiceEmits.set(company, debounce((company) => {
                emit({
                    io,
                    room_name: `${company}`,
                    user_type,
                    event_name: 'pos:update_invoice_data',
                    payload: {
                        code: "INVOICE_DATA_UPDATED",
                        message: "Actualizar listas."
                    },
                });
                console.log(`Debounced emit pos:update_invoice_data para compañía ${company}`);
            }, 2000)); // Aumentado a 2000ms para reducir la frecuencia de emisiones
        }
        return debouncedInvoiceEmits.get(company);
    };

   /*  if (table_stream) {
        table_stream.on('change', async (change) => {
            try {
                const { operationType, fullDocument } = (change || {})
                if (["insert", "update", "delete"].includes(operationType)) {
                    const { company } = (fullDocument || {})
                    if (company) {
                        // Usar la función debounced para las mesas de esta compañía
                        const debouncedEmit = getDebouncedTableEmit(company);
                        debouncedEmit(company);
                    }
                }
            } catch (error) {
                console.error('Error en table_stream change handler:', error);
            }
        });
    } */

    // Mapa para agrupar eventos de cambio por compañía
    const invoiceStreamEvents = new Map();

    /* if (invoice_stream) {
        invoice_stream.on('change', async (change) => {
            const dayjs = require("dayjs");

            try {
                const isValidObjectId = require('mongoose').isValidObjectId
                const { fullDocument, operationType } = (change || {})
                if (["insert", "update"].includes(operationType)) {
                    const { company, invoice_type, createdAt } = (fullDocument || {})

                    const resend_invoice_data = [
                        ((invoice_type === "order") || (invoice_type === "remission")),
                        isValidObjectId(company),
                        (dayjs(createdAt).format("DD-MM-YYYY") === dayjs().format("DD-MM-YYYY"))
                    ].every((condition) => (condition === true))

                    if ((resend_invoice_data === true)) {
                        // Usar un debounce adicional a nivel de stream para evitar múltiples emisiones
                        // cuando se producen varios eventos de cambio en un corto período de tiempo
                        if (!invoiceStreamEvents.has(company)) {
                            console.log(`Configurando debounce de stream para compañía ${company}`);

                            invoiceStreamEvents.set(company, debounce(() => {
                                console.log(`Ejecutando debounced stream para compañía ${company}`);
                                // Usar la función debounced para facturas de esta compañía
                                const debouncedEmit = getDebouncedInvoiceEmit(company);
                                debouncedEmit(company);
                            }, 3000)); // Aumentado a 3000ms para el stream (más largo que el debounce de emisión)
                        }

                        // Llamar a la función debounced del stream
                        const debouncedStreamHandler = invoiceStreamEvents.get(company);
                        debouncedStreamHandler();
                    }
                }
            } catch (error) {
                console.error('Error en invoice_stream change handler:', error);
            }
        });
    } */

    // Cerrar streams al desconectar el socket para liberar recursos
    socket.on('disconnect', () => {
        if (table_stream) {
            table_stream.close();
            console.log(`Stream de tablas cerrado para socket ${socket.id}`);
        }
        if (invoice_stream) {
            invoice_stream.close();
            console.log(`Stream de facturas cerrado para socket ${socket.id}`);
        }
    });

}; // Cierre del módulo exportado
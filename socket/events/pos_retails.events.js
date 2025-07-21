const emit = require("../emit");
const InvoiceModel = require('../../database/models/Invoices');
const debounce = require('../debounce');

// Mapa para almacenar funciones debounced por compañía
const debouncedRetailEmits = new Map();

// Mapa para agrupar eventos de cambio por compañía
const retailStreamEvents = new Map();

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`

    // Filtrar streams por compañía para reducir la carga
    let invoice_stream = null;
    
   /*  if (COMPANY_ID) {
        invoice_stream = InvoiceModel.watch([
            { $match: { 'fullDocument.company': COMPANY_ID } }
        ], { fullDocument: 'updateLookup' });
        
        console.log(`Stream retail inicializado para compañía ${COMPANY_ID}, socket ${socket.id}`);
    } */

    socket.on('get_order_list', async () => {
        const dayjs = require("dayjs");
        try {
            const init_date = dayjs().startOf("day").toDate()
            const end_date = dayjs().endOf("day").toDate()

            const orders = await InvoiceModel.find({
                company: COMPANY_ID,
                invoice_type: "order",
                createdAt: {
                    $gte: init_date,
                    $lte: end_date,
                }
            })
            .populate({
                path: "customer",
                select: { name: 1 }
            })
            .populate({
                path: "table",
                select: { name: 1, _id: 1 }
            })
            .sort({ createdAt: -1 })
            .select({ invoice_type: 1, order_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1 })
            .lean()

            socket.emit("retail_order_list", orders);
        } catch (error) {
            throw error
        }
    })
    
    socket.on('get_remission_list', async () => {
        const dayjs = require("dayjs");
        try {
            const init_date = dayjs().startOf("day").toDate()
            const end_date = dayjs().endOf("day").toDate()

            const remissions = await InvoiceModel.find({
                company: COMPANY_ID,
                invoice_type: "remission",
                createdAt: {
                    $gte: init_date,
                    $lte: end_date,
                }
            })
            .populate({
                path: "customer",
                select: { name: 1 }
            })
            .sort({ remission_number: -1 })
            .select({ invoice_type: 1, electronic_document: 1, remission_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1 })
            .lean()

            socket.emit("retail_remission_list", remissions);
        } catch (error) {
            throw error
        }
    })

    // Función para obtener o crear una función debounced para una compañía específica
    const getOrCreateDebouncedEmit = (companyId) => {
        if (!debouncedRetailEmits.has(companyId)) {
            // Crear una nueva función debounced para esta compañía
            const debouncedFn = debounce((companyRoomName) => {
                console.log(`Debounced emit re_request_data para compañía ${companyId}`);
                io.to(companyRoomName).emit("re_request_data", {
                    code: "UPDATE_ORDER_LIST",
                    message: "Actualizar listas de pedidos."
                });
            }, 2000); // Aumentado a 2000ms para reducir la frecuencia de emisiones
            
            debouncedRetailEmits.set(companyId, debouncedFn);
        }
        
        return debouncedRetailEmits.get(companyId);
    };

    // Streams Events
   /*  if (invoice_stream) {
        invoice_stream.on('change', async (change) => {
            const dayjs = require("dayjs");
            try {
                const isValidObjectId = require('mongoose').isValidObjectId
                const { fullDocument, operationType } = (change || {})
                if( ["insert", "update"].includes(operationType) ){
                    const { company, invoice_type, createdAt } = (fullDocument || {})

                    const resend_invoice_data = [
                        ((invoice_type === "order") || (invoice_type === "remission")),
                        isValidObjectId(company),
                        (dayjs(createdAt).format("DD-MM-YYYY") === dayjs().format("DD-MM-YYYY"))
                    ].every((condition) => (condition === true))

                    if( (resend_invoice_data === true) ){
                        // Usar un debounce adicional a nivel de stream para evitar múltiples emisiones
                        // cuando se producen varios eventos de cambio en un corto período de tiempo
                        const companyId = company.toString();
                        const companyRoomName = `${companyId}`;
                        
                        if (!retailStreamEvents.has(companyId)) {
                            console.log(`Configurando debounce de stream retail para compañía ${companyId}`);
                            
                            retailStreamEvents.set(companyId, debounce(() => {
                                console.log(`Ejecutando debounced stream retail para compañía ${companyId}`);
                                // Usar la función debounced para esta compañía
                                const debouncedEmit = getOrCreateDebouncedEmit(companyId);
                                debouncedEmit(companyRoomName);
                            }, 3000)); // Aumentado a 3000ms para el stream (más largo que el debounce de emisión)
                        }
                        
                        // Llamar a la función debounced del stream
                        const debouncedStreamHandler = retailStreamEvents.get(companyId);
                        debouncedStreamHandler();
                    }
                }
            } catch (error) {
                console.error("Error en el stream de invoices (retail):", error);
                // No lanzar el error para evitar que el stream se detenga
            }
        });
    } */

    // Cerrar streams al desconectar el socket para liberar recursos
    socket.on('disconnect', () => {
        if (invoice_stream) {
            invoice_stream.close();
            console.log(`Stream de retail cerrado para socket ${socket.id}`);
        }
    });
}
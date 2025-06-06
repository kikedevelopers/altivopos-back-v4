const emit = require("../emit");
const InvoiceModel = require('../../database/models/Invoices');

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`

    const invoice_stream = InvoiceModel.watch([], { fullDocument: 'updateLookup' });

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

    // Streams Events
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
                    io.to(COMPANY_ROOM_NAME).emit("re_request_data", {
                        code: "UPDATE_ORDER_LIST",
                        message: "Actualizar listas de pedidos."
                    });
                }

            }
        } catch (error) {
            throw error
        }
    })

}
const emit = require("../emit");
const InvoiceModel = require('../../database/models/Invoices');

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`

    const invoice_stream = InvoiceModel.watch([], { fullDocument: 'updateLookup' });

    socket.on('get_sale_reports', async (payload) => {
        const Invoicing = require("../../controllers/InvoicingController/classes/Invoicing");
        try {
            const user = socket_context?.user || {}
            const is_employee = Boolean(user?.is_employee)
            const role_privileges = socket_context?.role_privileges || null
            const utype = user?.user_type || user_type

            const isAdminLike = (!is_employee && ['super','admin','development'].includes(utype)) || role_privileges === 'all'

            const reports = await Invoicing.salesReport({
                ...payload,
                company_id: COMPANY_ID,
                filter_user_id: isAdminLike ? null : user?._id,
                exclude_paid_credits: true,
            })
            socket.emit("sale_reports", reports);
        } catch (error) {
            console.log(error)
        }
    })

    // Streams Events
    // invoice_stream.on('change', async (change) => {
    //     const dayjs = require("dayjs");
    //     try {
    //         const isValidObjectId = require('mongoose').isValidObjectId
    //         const { fullDocument, operationType } = (change || {})
    //         if( ["insert", "update"].includes(operationType) ){
    //             const { company, invoice_type, createdAt } = (fullDocument || {})

    //             const resend_invoice_data = [
    //                 ((invoice_type === "order") || (invoice_type === "remission")),
    //                 isValidObjectId(company),
    //                 (dayjs(createdAt).format("DD-MM-YYYY") === dayjs().format("DD-MM-YYYY"))
    //             ].every((condition) => (condition === true))

    //             if( (resend_invoice_data === true) ){
    //                 io.to(COMPANY_ROOM_NAME).emit("re_request_data", {
    //                     code: "UPDATE_ORDER_LIST",
    //                     message: "Actualizar listas de pedidos."
    //                 });
    //             }

    //         }
    //     } catch (error) {
    //         throw error
    //     }
    // })

}
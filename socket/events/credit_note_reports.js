const emit = require("../emit");
const InvoiceModel = require('../../database/models/Invoices');

module.exports = ({ socket, io, user_type }) => {
    const socket_context = (socket?.locals || {})
    const COMPANY_ID = socket_context?.company?._id
    const COMPANY_ROOM_NAME = `${COMPANY_ID}`

    socket.on('get_credit_note_reports', async (payload) => {
        const Invoicing = require("../../controllers/InvoicingController/classes/Invoicing");
        try {
            const user = socket_context?.user || {}
            const is_employee = Boolean(user?.is_employee)
            const role_privileges = socket_context?.role_privileges || null
            const utype = user?.user_type || user_type

            const isAdminLike = (!is_employee && ['super', 'admin', 'development'].includes(utype)) || role_privileges === 'all'

            const reports = await Invoicing.creditNoteReport({
                ...payload,
                company_id: COMPANY_ID,
                filter_user_id: isAdminLike ? null : user?._id,
            })
            socket.emit("credit_note_reports", reports);
        } catch (error) {
            console.log(error)
        }
    })

}

const emit = require("../emit");

module.exports = ({ socket, io, user_type }) => {

    socket.on('dashboard_init_data', async () => {
        try {
            const { company, user } = (socket?.locals || {})

            const CompanyConfig = require("../../database/models/CompanyConfig");
            const company_config = await CompanyConfig.findOne({ company: company?._id })
                .select({  updatedAt: 0, company: 0, _id: 0 })
                .populate({
                    path: "pos",
                    select: { value: 1 }
                })
                .lean()

            company_config.pos = company_config.pos.value

            delete company.apidian_token
            socket.emit("session_data", {
                ...(user || {}),
                company:{
                    ...company,
                    config: company_config
                }
            })

        } catch (error) {
            throw error
        }
    })

}
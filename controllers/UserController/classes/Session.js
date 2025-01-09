module.exports = class Session {
    constructor() {
        this.user_model = require('../../../database/models/Users');
        this.company_model = require('../../../database/models/Company');
    }

    data({ user_id="67801bf2608f6f32c72ee59f" }){
        const data = this.user_model.findOne({
            _id: user_id
        })
        .select({ updatedAt: 0, password: 0 })
        .populate({
            path: 'company',
            select: { updatedAt: 0, createdAt: 0 }
        })
        .lean()
        return data
    }
}
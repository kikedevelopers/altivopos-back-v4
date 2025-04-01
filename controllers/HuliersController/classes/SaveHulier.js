const HttpError = require("../../../classes/HttpError");
const MongoSession = require("../../../classes/MongoSession");

module.exports = class SaveHulier extends MongoSession {
    constructor({ session }) {
        super(session)
        this.session = session;
        this.Haulier = require("../../../database/models/Hauliers");
    }

    async exec(payload) {
        this.#validate(payload);
        try {
            const new_haulier = await this.#saveHaulier(payload);
            return new_haulier;
        } catch (error) {
            throw new HttpError(500, error.message);
        }
    }

    #validate(payload) {
        const { company_id, name } = payload;
        if (!company_id || !name) {
            throw new HttpError(400, "Company ID and name are required");
        }
    }

    #saveHaulier(payload) {
        const { company_id, name } = payload;
        return this.Haulier.create({
            company: company_id,
            name
        }, { session: this.session });
    }
};

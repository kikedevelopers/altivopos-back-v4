const HttpError = require("../../../classes/HttpError");

module.exports = class SaveHulier {
    constructor() {
        this.Haulier = require("../../../database/models/Hauliers");
    }

    async exec(payload) {
        await this.#validate(payload);
        try {
            const new_haulier = await this.#saveHaulier(payload);
            return new_haulier;
        } catch (error) {
            throw new HttpError(error.message, 500);
        }
    }

    async #validate(payload) {
        const { company_id, name } = payload;
        if (!company_id || !name) {
            throw new HttpError("Company ID and name are required", 400);
        }
    }

    async #saveHaulier(payload) {
        const { company_id, name } = payload;
        const haulier = await this.Haulier.create({
            company: company_id,
            name
        });
        return {
            _id: haulier._id,
            name: haulier.name
        };
    }
};

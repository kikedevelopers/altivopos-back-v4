
module.exports = {
    ACCOUNT_TYPES: ['checking_account', 'current_account'], // Tipos de cuenta bancaria
    ACCOUNT_HOLDER_TYPES: ['legal_person', 'natural_person'], // Tipos de titular de cuentas bancarias
    ENTITIES_MOVEMENTS: () => {
        const Pocket = require("../../database/models/Pocket");
        const Bank = require("../../database/models/Bank");
        return [
            Pocket.modelName,
            Bank.modelName,
        ]
    },
    MOVEMENTS_TYPES: ["transfer"],
}
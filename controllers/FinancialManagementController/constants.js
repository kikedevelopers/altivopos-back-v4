const MOVEMENTS_TYPES = ["transfer", "variable_expense"]; // 0: transfer, 1: variable_expense

module.exports = {
    ACCOUNT_TYPES: ['checking_account', 'current_account'], // Tipos de cuenta bancaria
    ACCOUNT_HOLDER_TYPES: ['legal_person', 'natural_person'], // Tipos de titular de cuentas bancarias

    ENTITIES_MOVEMENTS: () => {
        const Company = require("../../database/models/Company");
        const Pocket = require("../../database/models/Pocket");
        const Bank = require("../../database/models/Bank");
        const VariableExpense = require("../../database/models/VariableExpense");

        return [
            Company.modelName,
            Pocket.modelName,
            Bank.modelName,
            VariableExpense.modelName,
        ]
    },
    MOVEMENTS_TYPES,
}
const MOVEMENTS_TYPES = ["transfer", "variable_expense", "sale_payment", "purchase_payment", "capital", "customer_refund"]; // 0: transfer, 1: variable_expense, 2: sale_payment, 3: purchase_payment, 4: capital, 5: customer_refund

module.exports = {
    ACCOUNT_TYPES: ['checking_account', 'current_account'], // Tipos de cuenta bancaria
    ACCOUNT_HOLDER_TYPES: ['legal_person', 'natural_person'], // Tipos de titular de cuentas bancarias

    ENTITIES_MOVEMENTS: () => {
        const Company = require("../../database/models/Company");
        const Pocket = require("../../database/models/Pocket");
        const Bank = require("../../database/models/Bank");
        const VariableExpense = require("../../database/models/VariableExpense");
        const Users = require("../../database/models/Users");
        const Invoices = require("../../database/models/Invoices");
        const Purchases = require("../../database/models/Purchases");
        const Employees = require("../../database/models/Employees");
        const EmployeeBox = require("../../database/models/EmployeeBox");
        const Customer = require("../../database/models/Customer");
        const DeliveryShipping = require("../../database/models/DeliveryShipping");

        return [
            Company.modelName,
            Pocket.modelName,
            Bank.modelName,
            VariableExpense.modelName,
            Users.modelName,
            Invoices.modelName,
            Purchases.modelName,
            Employees.modelName,
            EmployeeBox.modelName,
            Customer.modelName,
            DeliveryShipping.modelName,
        ]
    },
    MOVEMENTS_TYPES,
}
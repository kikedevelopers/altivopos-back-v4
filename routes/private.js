const router = require('express').Router()
const { requireAllowedAccess, attachEmployeeRole } = require('../middlewares/AccessControl')

const privates = [
    require('./user'),
    require('./authorization'),
    require('./customers'),
    require('./customer_classifications'),
    require('./categories'),
    require('./packaging'),
    require('./products_and_services'),
    require('./invoicing'),
    require('./pos_restaurant'),
    require('./pos_retail'),
    require('./pos_global'),
    require('./super'),
    require('./financial_management'),
    require('./variable_expenses'),
    require('./fixed_expenses'),
    require('./utils'),
    require('./providers'),
    require('./purchase'),
    require('./hulier'),
    require('./employee'),
    require('./employee_boxes'),
    require('./roles'),
    require('./daily_cash_close'),
    require('./total_daily_cash_close'),
    require('./close_inventory'),
    require('./delivery')
]

// Aplica control de tipo de usuario y adjunta rol antes de todas las rutas privadas
router.use(requireAllowedAccess, attachEmployeeRole)

for (let private of privates) {
    router.use(private)
}

module.exports = router
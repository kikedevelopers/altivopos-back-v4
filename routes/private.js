const router = require('express').Router()

const privates = [
    require('./user'),
    require('./customers'),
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
    require('./utils'),
    require('./providers'),
    require('./purchase'),
    require('./hulier'),
    require('./employee'),
    require('./employee_boxes'),
    require('./roles'),
    require('./daily_cash_close'),
    require('./total_daily_cash_close'),
    require('./close_inventory')
]

for( let private of privates ){
    router.use(private)
}

module.exports = router
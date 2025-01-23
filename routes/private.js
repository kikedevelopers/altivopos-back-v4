const router = require('express').Router()

const privates = [
    require('./user'),
    require('./customers'),
    require('./packaging'),
    require('./products_and_services'),
    require('./invoicing'),
    require('./utils'),
]

for( let private of privates ){
    router.use(private)
}

module.exports = router
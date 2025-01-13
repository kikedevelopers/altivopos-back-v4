const router = require('express').Router()

const privates = [
    require('./user'),
    require('./customers'),
    require('./utils'),
]

for( let private of privates ){
    router.use(private)
}

module.exports = router
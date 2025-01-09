const router = require('express').Router()

const privates = [
    require('./user'),
]

for( let private of privates ){
    router.use(private)
}

module.exports = router
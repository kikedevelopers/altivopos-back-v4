const router = require('express').Router()

const publics = [
    require('./index'),
    require('./authentication'),
    require('./files'),
]

for( let public of publics ){
    router.use(public)
}

module.exports = router
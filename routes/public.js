const router = require('express').Router()

const publics = [
    require('./index'),
    require('./authentication'),
]

for( let public of publics ){
    router.use(public)
}

module.exports = router
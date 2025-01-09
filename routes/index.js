const router = require('express').Router()

router.get('/', (req, res) => { 
    res.send('Api funcionando')
})



module.exports = router
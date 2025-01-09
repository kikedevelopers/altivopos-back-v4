const mongoose = require('mongoose')
const getEnv = require('../utils/getEnv')

const DB_HOST = getEnv("DB_HOST")
const DB_NAME = getEnv("DB_NAME")

mongoose.connect(`${DB_HOST}/${DB_NAME}?replicaSet=rs0`)
.then(() => console.log('Conexión con MongoDB establecida con éxito'))
.catch(err => console.log("Error de conexión con MongoDB", err))

module.exports = mongoose
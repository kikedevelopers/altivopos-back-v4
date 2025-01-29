const { Sequelize } = require("sequelize");
const getEnv = require('../../utils/getEnv')

const HOST = getEnv('MYSQL_HOST')
const PORT = getEnv('MYSQL_PORT')
const DATABASE = getEnv('MYSQL_DATABASE')
const USERNAME = getEnv('MYSQL_USERNAME')
const PASSWORD = getEnv('MYSQL_PASSWORD')

const sequelize = new Sequelize(DATABASE, USERNAME, PASSWORD, {
    host: HOST,
    port: Number(PORT),
    dialect: 'mysql',
});

sequelize.authenticate()
    .then(() => {
        console.log(`--> Conexión con ${HOST} establecida con éxito <--`)
    })
    .catch((err) => {
        console.log(err)
    })

module.exports = sequelize
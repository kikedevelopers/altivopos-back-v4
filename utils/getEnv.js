const getEnv = (var_name) => {
    require('dotenv').config()
    return process.env[var_name]
}

module.exports = getEnv
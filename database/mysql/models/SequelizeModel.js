
module.exports = (model_name) => {
    const sequelize = require("../config")
    return sequelize.define(model_name, {}, { tableName: model_name, timestamps: false, defaultScope: { raw: true } })
}
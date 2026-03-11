const mongoose = require('mongoose')
const getEnv = require('../utils/getEnv')

const fs = require('fs');
const path = require('path');

const NODE_ENV = getEnv("NODE_ENV")
const DB_HOST = getEnv("DB_HOST")
const DB_NAME = getEnv("DB_NAME")

const URL_DB = (NODE_ENV === "production") ? `${DB_HOST}/${DB_NAME}?authSource=admin&replicaSet=rs0` : `${DB_HOST}/${DB_NAME}?authSource=admin&replicaSet=rs0&directConnection=true`

mongoose.connect(URL_DB)
    .then(async () => {
        console.log('Conexión con MongoDB establecida con éxito')

        const models_path = path.join(__dirname, './models');
        fs.readdirSync(models_path).forEach(file => {
            if (file.endsWith('.js')) {
                require(path.join(models_path, file));
            }
        });

        const models = mongoose.modelNames();
        for (const model_name of models) {
            const model = mongoose.model(model_name);
            console.log(`Sincronizando índices para el modelo: ${model_name}`);
            model.syncIndexes()
                .then(() => console.log(`Índices sincronizados para el modelo: ${model_name}`))
                .catch(err => console.log(`Error al sincronizar índices para el modelo: ${model_name}`, err));
        }
    })
    .catch(err => console.log("Error de conexión con MongoDB", err))

module.exports = mongoose
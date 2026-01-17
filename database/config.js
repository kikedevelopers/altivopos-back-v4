const mongoose = require('mongoose')
const getEnv = require('../utils/getEnv')

const fs = require('fs');
const path = require('path');

const NODE_ENV = getEnv("NODE_ENV")
const DB_HOST = getEnv("DB_HOST")
const DB_NAME = getEnv("DB_NAME")

const URL_DB = (NODE_ENV === "production") ? `${DB_HOST}/${DB_NAME}?authSource=admin&replicaSet=rs0` : `${DB_HOST}/${DB_NAME}?replicaSet=rs0`

mongoose.connect(URL_DB)
    .then(async () => {
        console.log('Conexión con MongoDB establecida con éxito')

        // Migración: corregir índice order_number para soportar quotes con null
        try {
            const db = mongoose.connection.db;
            const invoicesCollection = db.collection('invoices');
            const indexes = await invoicesCollection.indexes();
            const orderNumberIndex = indexes.find(idx => idx.name === 'company_1_order_number_1');

            console.log('Verificando índice order_number...');

            if (orderNumberIndex) {
                const hasCorrectFilter = orderNumberIndex.partialFilterExpression?.order_number?.$type === 'number';
                console.log('Índice encontrado:', JSON.stringify(orderNumberIndex.partialFilterExpression));
                console.log('¿Tiene filtro correcto ($type: number)?:', hasCorrectFilter);

                if (!hasCorrectFilter) {
                    console.log('⚠️ Eliminando índice incorrecto...');
                    await invoicesCollection.dropIndex('company_1_order_number_1');
                    console.log('✅ Índice eliminado, se recreará con $type: number');
                }
            } else {
                console.log('Índice no existe, se creará automáticamente');
            }
        } catch (migrationError) {
            console.log('Error en migración:', migrationError.message);
        }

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
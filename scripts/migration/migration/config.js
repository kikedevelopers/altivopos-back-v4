const mongoose = require('mongoose');

/**
 * Configuración de conexiones para el script de migración
 * Maneja conexiones a ambas bases de datos (V3 y V4)
 */

class MigrationConfig {
    constructor() {
        this.v3Connection = null;
        this.v4Connection = null;
    }

    /**
     * Conecta a la base de datos V3 (facillv3-back)
     */
    async connectV3() {
        try {
            const USERNAME = 'facillapp';
            const PASSWORD = 'FacillAppDatabaseInstance0.2023';
            const DB_HOST = 'atlascluster.mongodb.net';
            const DB_NAME = 'facillv3';

            const connectionString = `mongodb+srv://${USERNAME}:${PASSWORD}@${DB_HOST}/${DB_NAME}?retryWrites=true&w=majority`;

            this.v3Connection = await mongoose.createConnection(connectionString, {
                useNewUrlParser: true,
                useUnifiedTopology: true,
            });

            console.log('✓ Conexión establecida con MongoDB V3 (facillv3-back)');
            return this.v3Connection;
        } catch (error) {
            console.error('✗ Error al conectar con MongoDB V3:', error.message);
            throw error;
        }
    }

    /**
     * Conecta a la base de datos V4 (app_backv4)
     */
    async connectV4() {
        try {
            const DB_HOST = 'mongodb://altivopos_admindb:Alt1v0p02m0ng0DB@18.117.233.135:27017';
            const DB_NAME = 'altivopos';

            const connectionString = `${DB_HOST}/${DB_NAME}?authSource=admin`;

            this.v4Connection = await mongoose.createConnection(connectionString, {
                useNewUrlParser: true,
                useUnifiedTopology: true,
            });

            console.log('✓ Conexión establecida con MongoDB V4 (app_backv4)');
            return this.v4Connection;
        } catch (error) {
            console.error('✗ Error al conectar con MongoDB V4:', error.message);
            throw error;
        }
    }

    /**
     * Cierra ambas conexiones
     */
    async closeConnections() {
        try {
            if (this.v3Connection) {
                await this.v3Connection.close();
                console.log('✓ Conexión V3 cerrada');
            }
            if (this.v4Connection) {
                await this.v4Connection.close();
                console.log('✓ Conexión V4 cerrada');
            }
        } catch (error) {
            console.error('✗ Error al cerrar conexiones:', error.message);
            throw error;
        }
    }

    /**
     * Obtiene un modelo de V3
     */
    getV3Model(modelName, schema) {
        if (!this.v3Connection) {
            throw new Error('No hay conexión establecida con V3');
        }
        try {
            return this.v3Connection.model(modelName);
        } catch (error) {
            return this.v3Connection.model(modelName, schema);
        }
    }

    /**
     * Obtiene un modelo de V4
     */
    getV4Model(modelName, schema) {
        if (!this.v4Connection) {
            throw new Error('No hay conexión establecida con V4');
        }
        try {
            return this.v4Connection.model(modelName);
        } catch (error) {
            return this.v4Connection.model(modelName, schema);
        }
    }
}

module.exports = new MigrationConfig();
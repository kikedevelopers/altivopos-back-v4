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
            const DB_NAME = 'FacillDB_V3';
            
            // IMPORTANTE: Forzar conexión a la base de datos de producción
            // Hay dos opciones:
            
            // OPCIÓN 1: Usar túnel SSH (localhost) con parámetros explícitos
            // Esta opción es preferible si el túnel SSH está correctamente configurado
            //const connectionString = `mongodb://localhost:27017/${DB_NAME}`;
            
            // OPCIÓN 2: IP Remota (Solo si hay acceso directo)
            // Descomenta esta línea y comenta la anterior si necesitas conexión directa
            const connectionString = `mongodb://localhost:27018/${DB_NAME}`;

            this.v3Connection = mongoose.createConnection(connectionString, {
                useNewUrlParser: true,
                useUnifiedTopology: true,
            });

            // Esperar a que la conexión esté completamente lista
            await new Promise((resolve, reject) => {
                this.v3Connection.once('open', () => {
                    console.log('✓ Conexión establecida con MongoDB V3 (facillv3-back)');
                    resolve();
                });
                this.v3Connection.once('error', (error) => {
                    console.error('✗ Error al conectar con MongoDB V3:', error.message);
                    reject(error);
                });
            });

            // Registrar schemas de V3
            this.registerV3Schemas();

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
            // DESARROLLO: Usar túnel SSH local con autenticación
            // Ejecutar primero: ssh -i aws-main-key.unknown -L 27019:localhost:27017 ubuntu@18.117.233.135
            const DB_HOST = 'mongodb://altivopos_admindb:Alt1v0p02m0ng0DB@localhost:27019';
            //'mongodb://34.134.2.46:27027,34.134.2.46:27028,34.134.2.46:27029'
            //'mongodb://altivopos_admindb:Alt1v0p02m0ng0DB@localhost:27019';

            // PRODUCCIÓN: Conexión directa
            // const DB_HOST = 'mongodb://altivopos_admindb:Alt1v0p02m0ng0DB@18.117.233.135:27017';

            const DB_NAME = 'altivopos';

            const connectionString = `${DB_HOST}/${DB_NAME}?authSource=admin`;

            this.v4Connection = mongoose.createConnection(connectionString, {
                useNewUrlParser: true,
                useUnifiedTopology: true,
            });

            // Esperar a que la conexión esté completamente lista
            await new Promise((resolve, reject) => {
                this.v4Connection.once('open', () => {
                    console.log('✓ Conexión establecida con MongoDB V4 (app_backv4)');
                    resolve();
                });
                this.v4Connection.once('error', (error) => {
                    console.error('✗ Error al conectar con MongoDB V4:', error.message);
                    reject(error);
                });
            });

            // Registrar schemas de V4
            this.registerV4Schemas();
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
     * Registra todos los schemas de V3
     */
    registerV3Schemas() {
        try {
            const basePath = '../../../../facillv3-back/database/models';

            // Registrar modelos de V3 (extraer schema del modelo exportado)
            this.v3Connection.model('Business', require(`${basePath}/Business`).schema);
            this.v3Connection.model('BusinessSetting', require(`${basePath}/BusinessSetting`).schema);
            this.v3Connection.model('User', require(`${basePath}/Users`).schema);
            this.v3Connection.model('Roles', require(`${basePath}/Roles`).schema);
            this.v3Connection.model('Product', require(`${basePath}/Product`).schema);
            this.v3Connection.model('Customer', require(`${basePath}/Customers`).schema);
            this.v3Connection.model('Provider', require(`${basePath}/Provider`).schema);
            this.v3Connection.model('Purchases', require(`${basePath}/Purchases`).schema);
            this.v3Connection.model('HistoryPurchasedProducts', require(`${basePath}/HistoryPurchasedProducts`).schema);
            this.v3Connection.model('PurchasePaymentHistory', require(`${basePath}/PurchasePaymentHistory`).schema);
            this.v3Connection.model('SalesCreditHistory', require(`${basePath}/SalesCreditHistory`).schema);
            this.v3Connection.model('VariableExpends', require(`${basePath}/VariableExpends`).schema);
            this.v3Connection.model('ClosingOfTheDay', require(`${basePath}/ClosingOfTheDay`).schema);
            this.v3Connection.model('FinancialClosure', require(`${basePath}/FinancialClosure`).schema);
            this.v3Connection.model('Banks', require(`${basePath}/Banks`).schema);
            this.v3Connection.model('Categories', require(`${basePath}/Categories`).schema);
            this.v3Connection.model('Employees', require(`${basePath}/Employees`).schema);

            console.log('✓ Schemas V3 registrados correctamente');
        } catch (error) {
            console.error('✗ Error al registrar schemas V3:', error.message);
            throw error;
        }
    }

    /**
     * Registra todos los schemas de V4
     */
    registerV4Schemas() {
        try {
            const basePath = '../../../database/models';

            // Registrar modelos de V4 (extraer schema del modelo exportado)
            this.v4Connection.model('Company', require(`${basePath}/Company`).schema);
            this.v4Connection.model('CompanyConfig', require(`${basePath}/CompanyConfig`).schema);
            this.v4Connection.model('Users', require(`${basePath}/Users`).schema);
            this.v4Connection.model('Roles', require(`${basePath}/Roles`).schema);
            this.v4Connection.model('Product', require(`${basePath}/Product`).schema);
            this.v4Connection.model('Customer', require(`${basePath}/Customer`).schema);
            this.v4Connection.model('Provider', require(`${basePath}/Provider`).schema);
            this.v4Connection.model('Purchase', require(`${basePath}/Purchases`).schema);
            this.v4Connection.model('PurchaseLine', require(`${basePath}/PurchaseLine`).schema);
            this.v4Connection.model('PurchasePayments', require(`${basePath}/PurchasePayments`).schema);
            this.v4Connection.model('VariableExpense', require(`${basePath}/VariableExpense`).schema);
            this.v4Connection.model('DailyCashClose', require(`${basePath}/DailyCashClose`).schema);
            this.v4Connection.model('TotalDailyCashClose', require(`${basePath}/TotalDailyCashClose`).schema);
            this.v4Connection.model('Bank', require(`${basePath}/Bank`).schema);
            this.v4Connection.model('Category', require(`${basePath}/Category`).schema);
            this.v4Connection.model('Employees', require(`${basePath}/Employees`).schema);
            this.v4Connection.model('Packaging', require(`${basePath}/Packaging`).schema);
            this.v4Connection.model('Pocket', require(`${basePath}/Pocket`).schema);
            this.v4Connection.model('Hauliers', require(`${basePath}/Hauliers`).schema);
            this.v4Connection.model('Invoices', require(`${basePath}/Invoices`).schema);
            this.v4Connection.model('InvoiceLines', require(`${basePath}/InvoiceLines`).schema);
            this.v4Connection.model('InvoicePayments', require(`${basePath}/InvoicePayments`).schema);
            this.v4Connection.model('TypePaymentsMode', require(`${basePath}/TypePaymentsMode`).schema);

            console.log('✓ Schemas V4 registrados correctamente');
        } catch (error) {
            console.error('✗ Error al registrar schemas V4:', error.message);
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
const config = require('./config');
const logger = require('./utils/logger');
const idMapper = require('./utils/id-mapper');
const preValidator = require('./validators/pre-migration.validator');
const postValidator = require('./validators/post-migration.validator');

// Mappers - TODOS LOS 19 MAPPERS
const companyMapper = require('./mappers/company.mapper');
const companyConfigMapper = require('./mappers/company-config.mapper');
const bankMapper = require('./mappers/bank.mapper');
const pocketMapper = require('./mappers/pocket.mapper');
const categoryMapper = require('./mappers/category.mapper');
const packagingMapper = require('./mappers/packaging.mapper');
const haulierMapper = require('./mappers/haulier.mapper');
const customerMapper = require('./mappers/customer.mapper');
const providerMapper = require('./mappers/provider.mapper');
const productMapper = require('./mappers/product.mapper');
const purchaseMapper = require('./mappers/purchase.mapper');
const purchasePaymentMapper = require('./mappers/purchase-payment.mapper');
const invoiceMapper = require('./mappers/invoice.mapper');
const variableExpenseMapper = require('./mappers/variable-expense.mapper');
const dailyCashCloseMapper = require('./mappers/daily-cash-close.mapper');
const totalDailyCashCloseMapper = require('./mappers/total-daily-cash-close.mapper');
const roleMapper = require('./mappers/role.mapper');
const employeeMapper = require('./mappers/employee.mapper');
const userMapper = require('./mappers/user.mapper');

/**
 * Script principal de migración de clientes
 * Uso: node migrate-client.js <company_id>
 */

class ClientMigration {
    constructor(companyId) {
        this.companyId = companyId;
        this.v3Connection = null;
        this.v4Connection = null;
        this.migratedCollections = [];
    }

    /**
     * Inicia el proceso de migración
     */
    async run() {
        try {
            logger.startLog(this.companyId);
            logger.info(`Iniciando migración para Company ID: ${this.companyId}`);

            // 1. Conectar a ambas bases de datos
            await this.connect();

            // 2. Validaciones pre-migración
            const preValidation = await preValidator.validateAll(
                this.v3Connection,
                this.v4Connection,
                this.companyId
            );

            if (!preValidation.valid) {
                throw new Error('Validaciones pre-migración fallaron');
            }

            // 3. Ejecutar migración por fases - TODAS LAS 8 FASES
            await this.migratePhase1(); // Datos maestros
            await this.migratePhase2(); // Catálogos
            await this.migratePhase3(); // Productos
            await this.migratePhase4(); // Compras
            await this.migratePhase5(); // Ventas
            await this.migratePhase6(); // Cierres
            await this.migratePhase7(); // Gastos
            await this.migratePhase8(); // Usuarios y permisos

            // 4. Validaciones post-migración
            await postValidator.validateAll(
                this.v3Connection,
                this.v4Connection,
                this.companyId,
                this.migratedCollections
            );

            // 5. Finalizar
            logger.success('¡MIGRACIÓN COMPLETADA EXITOSAMENTE!');
            logger.endLog();

        } catch (error) {
            logger.error('Error crítico en la migración', error);
            logger.endLog();
            throw error;
        } finally {
            await this.disconnect();
        }
    }

    /**
     * Conecta a ambas bases de datos
     */
    async connect() {
        logger.info('Conectando a bases de datos...');
        this.v3Connection = await config.connectV3();
        this.v4Connection = await config.connectV4();
    }

    /**
     * Desconecta de ambas bases de datos
     */
    async disconnect() {
        logger.info('Cerrando conexiones...');
        await config.closeConnections();
    }

    /**
     * FASE 1: Migrar datos maestros (Company, Config, Banks, Pockets)
     */
    async migratePhase1() {
        logger.info('='.repeat(80));
        logger.info('FASE 1: MIGRANDO DATOS MAESTROS');
        logger.info('='.repeat(80));

        await this.migrateCompany();
        await this.migrateCompanyConfig();
        await this.migrateBanks();
        await this.migratePockets();
    }

    /**
     * FASE 2: Migrar catálogos
     */
    async migratePhase2() {
        logger.info('='.repeat(80));
        logger.info('FASE 2: MIGRANDO CATÁLOGOS');
        logger.info('='.repeat(80));

        await this.migrateCategories();
        await this.migratePackaging();
        await this.migrateHauliers();
        await this.migrateProviders();
        await this.migrateCustomers();
    }

    /**
     * FASE 3: Migrar productos
     */
    async migratePhase3() {
        logger.info('='.repeat(80));
        logger.info('FASE 3: MIGRANDO PRODUCTOS');
        logger.info('='.repeat(80));

        await this.migrateProducts();
    }

    /**
     * FASE 4: Migrar compras
     */
    async migratePhase4() {
        logger.info('='.repeat(80));
        logger.info('FASE 4: MIGRANDO COMPRAS');
        logger.info('='.repeat(80));

        await this.migratePurchases();
        await this.migratePurchasePayments();
    }

    /**
     * FASE 5: Migrar ventas
     */
    async migratePhase5() {
        logger.info('='.repeat(80));
        logger.info('FASE 5: MIGRANDO VENTAS');
        logger.info('='.repeat(80));

        await this.migrateInvoices();
    }

    /**
     * FASE 6: Migrar cierres
     */
    async migratePhase6() {
        logger.info('='.repeat(80));
        logger.info('FASE 6: MIGRANDO CIERRES');
        logger.info('='.repeat(80));

        await this.migrateDailyCashClose();
        await this.migrateTotalDailyCashClose();
    }

    /**
     * FASE 7: Migrar gastos
     */
    async migratePhase7() {
        logger.info('='.repeat(80));
        logger.info('FASE 7: MIGRANDO GASTOS');
        logger.info('='.repeat(80));

        await this.migrateVariableExpenses();
    }

    /**
     * FASE 8: Migrar usuarios y permisos
     */
    async migratePhase8() {
        logger.info('='.repeat(80));
        logger.info('FASE 8: MIGRANDO USUARIOS Y PERMISOS');
        logger.info('='.repeat(80));

        await this.migrateRoles();
        await this.migrateEmployees();
        await this.migrateUsers();
    }

    // ... (continúa con todos los métodos de migración)
}
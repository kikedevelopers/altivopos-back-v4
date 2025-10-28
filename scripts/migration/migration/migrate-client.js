const config = require('./config');
const logger = require('./utils/logger');
const idMapper = require('./utils/id-mapper');
const preValidator = require('./validators/pre-migration.validator');
const postValidator = require('./validators/post-migration.validator');
const mongoose = require('mongoose');

/**
 * Limpia un documento de V3 eliminando todas las referencias BSON incompatibles
 * Convierte ObjectIds y otros tipos BSON a tipos JavaScript nativos
 * 
 * IMPORTANTE: Usa JSON.parse(JSON.stringify()) para forzar conversión de ObjectIds de V3
 */
function cleanV3Document(obj, isFirstCall = true) {
    if (obj === null || obj === undefined) {
        return obj;
    }

    // En la primera llamada, forzar conversión JSON para eliminar TODOS los ObjectIds de V3
    if (isFirstCall && typeof obj === 'object') {
        try {
            obj = JSON.parse(JSON.stringify(obj));
        } catch (e) {
            // Si falla JSON.stringify, continuar con el objeto original
            console.warn('cleanV3Document: No se pudo serializar objeto, continuando...', e.message);
        }
    }

    // Si es un ObjectId (detectar por _bsontype o por tener método toString y toHexString)
    // Esto ya no debería ocurrir después de JSON.parse(JSON.stringify())
    if (obj._bsontype === 'ObjectId' ||
        (obj.constructor && obj.constructor.name === 'ObjectId') ||
        (typeof obj.toHexString === 'function' && typeof obj.toString === 'function' && obj.id)) {
        return obj.toString();
    }

    // Si es una fecha, convertir a string ISO
    if (obj instanceof Date || obj._bsontype === 'Date') {
        return obj instanceof Date ? obj.toISOString() : new Date(obj).toISOString();
    }

    // Si es un array, limpiar cada elemento
    if (Array.isArray(obj)) {
        return obj.map(item => cleanV3Document(item, false));
    }

    // Si es un objeto, limpiar cada propiedad
    if (typeof obj === 'object') {
        const cleaned = {};
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                cleaned[key] = cleanV3Document(obj[key], false);
            }
        }
        return cleaned;
    }

    // Tipos primitivos se devuelven tal cual
    return obj;
}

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
const invoicePaymentMapper = require('./mappers/invoice-payment.mapper');
const variableExpenseMapper = require('./mappers/variable-expense.mapper');
const dailyCashCloseMapper = require('./mappers/daily-cash-close.mapper');
const totalDailyCashCloseMapper = require('./mappers/total-daily-cash-close.mapper');
const roleMapper = require('./mappers/role.mapper');
const employeeMapper = require('./mappers/employee.mapper');
const userMapper = require('./mappers/user.mapper');

class ClientMigration {
    constructor(companyId, options = {}) {
        console.log('Constructor - companyId type:', typeof companyId, companyId);
        console.log('Constructor - companyId constructor:', companyId.constructor ? companyId.constructor.name : 'no constructor');
        this.companyId = companyId;
        this.v3Connection = null;
        this.v4Connection = null;
        this.migratedCollections = [];
        
        // Opciones para controlar qué fases ejecutar
        this.options = {
            startFromPhase: options.startFromPhase || 1,
            endAtPhase: options.endAtPhase || 8,
            skipPhases: options.skipPhases || [],
            ...options
        };
    }

    async run() {
        try {
            logger.startLog(this.companyId);
            logger.info(`Iniciando migración para Company ID: ${this.companyId}`);
            await this.connect();

            //await this.cleanV4Data();

            /* const preValidation = await preValidator.validateAll(this.v3Connection, this.v4Connection, this.companyId);
            if (!preValidation.valid) throw new Error('Validaciones pre-migración fallaron'); */

            // Cada fase tiene su propia transacción
            // Si falla una fase, las anteriores ya están guardadas
            
            // ✅ RECONSTRUIR idMapper desde V4 (para reiniciar desde cualquier fase)
            await this.rebuildIdMapperFromV4();
            
            // Ejecutar fases según configuración
            const phases = [
                // { num: 1, method: () => this.migratePhase1() }, // ✅ YA MIGRADO
                // { num: 2, method: () => this.migratePhase2() }, // ✅ YA MIGRADO  
                // { num: 3, method: () => this.migratePhase3() }, // ✅ YA MIGRADO
                { num: 4, method: () => this.migratePhase4() }, // 🔄 REINICIAR DESDE AQUÍ
                { num: 5, method: () => this.migratePhase5() },
                { num: 6, method: () => this.migratePhase6() },
                { num: 7, method: () => this.migratePhase7() },
                { num: 8, method: () => this.migratePhase8() }
            ];

            for (const phase of phases) {
                if (phase.num >= this.options.startFromPhase && 
                    phase.num <= this.options.endAtPhase && 
                    !this.options.skipPhases.includes(phase.num)) {
                    
                    logger.info(`Ejecutando Fase ${phase.num}...`);
                    await phase.method();
                } else {
                    logger.info(`Saltando Fase ${phase.num} (configuración)`);
                }
            }

            await postValidator.validateAll(this.v3Connection, this.v4Connection, this.companyId, this.migratedCollections);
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

    async connect() {
        logger.info('Conectando a bases de datos...');
        this.v3Connection = await config.connectV3();
        this.v4Connection = await config.connectV4();
    }

    async disconnect() {
        logger.info('Cerrando conexiones...');
        await config.closeConnections();
    }

    async rebuildIdMapperFromV4() {
        try {
            logger.info('Reconstruyendo idMapper desde datos existentes en V4...');
            const { ObjectId } = require('mongodb');
            
            // Mapear todas las colecciones que ya existen en V4
            const mappings = [
                { v3Name: 'Provider', v4Model: 'Provider' },
                { v3Name: 'Customer', v4Model: 'Customer' },
                { v3Name: 'Product', v4Model: 'Product' },
                { v3Name: 'Purchase', v4Model: 'Purchase' },
                { v3Name: 'PurchasePayment', v4Model: 'PurchasePayments' },
                { v3Name: 'Invoice', v4Model: 'Invoices' },
                { v3Name: 'Category', v4Model: 'Category' },
                { v3Name: 'Packaging', v4Model: 'Packaging' },
                { v3Name: 'Hauliers', v4Model: 'Hauliers' },
                { v3Name: 'Bank', v4Model: 'Bank' },
                { v3Name: 'Pocket', v4Model: 'Pocket' }
            ];

            let totalMapped = 0;
            
            for (const mapping of mappings) {
                try {
                    const ModelV4 = this.v4Connection.model(mapping.v4Model);
                    const docs = await ModelV4.find({ company: this.companyId }).select('_id').lean();
                    
                    // Asumir que los IDs se conservaron (V3 _id = V4 _id)
                    for (const doc of docs) {
                        idMapper.set(mapping.v3Name, doc._id.toString(), doc._id);
                        totalMapped++;
                    }
                    
                    if (docs.length > 0) {
                        logger.info(`  - ${mapping.v3Name}: ${docs.length} IDs mapeados`);
                    }
                } catch (error) {
                    // Ignorar si el modelo no existe o no hay datos
                    logger.debug(`  - ${mapping.v3Name}: No se pudo mapear (${error.message})`);
                }
            }
            
            logger.success(`Total de IDs reconstruidos: ${totalMapped}`);
        } catch (error) {
            logger.warning('Error al reconstruir idMapper, continuando...', error.message);
        }
    }

    async cleanV4Data() {
        try {
            logger.info('Limpiando datos existentes en V4 para esta compañía...');
            const { ObjectId } = require('mongodb');
            const companyObjId = new ObjectId(this.companyId);

            // Lista de colecciones a limpiar
            const collections = [
                'companies',
                'companyconfigs',
                'users',
                'roles',
                'employees',
                'categories',
                'packagings',
                'hauliers',
                'providers',
                'customers',
                'products',
                'purchases',
                'purchaselines',
                'purchasepayments',
                'invoices',
                'invoicelines',
                'invoicepayments', // ✅ Agregado: se migra en Fase 5
                'banks',
                'pockets',
                'variableexpenses',
                'dailycashcloses',
                'totaldailycashcloses'
            ];

            let totalDeleted = 0;
            for (const collectionName of collections) {
                try {
                    const collection = this.v4Connection.db.collection(collectionName);
                    const result = await collection.deleteMany({ company: companyObjId });
                    if (result.deletedCount > 0) {
                        logger.info(`  - ${collectionName}: ${result.deletedCount} documentos eliminados`);
                        totalDeleted += result.deletedCount;
                    }
                } catch (error) {
                    // Ignorar errores si la colección no existe
                    if (error.code !== 26) { // NamespaceNotFound
                        logger.warning(`  - Error al limpiar ${collectionName}: ${error.message}`);
                    }
                }
            }

            logger.success(`Total de documentos eliminados: ${totalDeleted}`);
        } catch (error) {
            logger.error('Error al limpiar datos en V4', error);
            throw error;
        }
    }

    async migratePhase1() {
        const session = undefined; //await this.v4Connection.startSession();
        try {
            logger.info('='.repeat(80));
            logger.info('FASE 1: MIGRANDO DATOS MAESTROS');
            logger.info('='.repeat(80));
            await this.migrateCompany(session);
            await this.migrateCompanyConfig(session);
            await this.migrateUsers(session);
            await this.migrateRoles(session);
            await this.migrateEmployees(session);
            logger.success('FASE 1 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase2() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 2: MIGRANDO CATÁLOGOS');
            logger.info('='.repeat(80));
            await this.migrateCategories(session);
            await this.migratePackaging(session);
            await this.migrateHauliers(session);
            await this.migrateProviders(session);
            await this.migrateCustomers(session);

            logger.success('FASE 2 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase3() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 3: MIGRANDO PRODUCTOS');
            logger.info('='.repeat(80));
            await this.migrateProducts(session);

            logger.success('FASE 3 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase4() {
        // Las compras ya tienen transacciones individuales, no necesitan una transacción global
        logger.info('='.repeat(80));
        logger.info('FASE 4: MIGRANDO COMPRAS');
        logger.info('='.repeat(80));
        await this.migratePurchases(null); // null porque cada compra tiene su propia transacción

        // Los pagos sí necesitan transacción
        const session = undefined; //await this.v4Connection.startSession();
        try {

            await this.migratePurchasePayments(session);

            logger.success('FASE 4 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase5() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 5: MIGRANDO VENTAS');
            logger.info('='.repeat(80));
            await this.migrateInvoices(session);
            await this.migrateInvoicePayments(session);

            logger.success('FASE 5 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase6() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 6: MIGRANDO BANCOS Y CAJAS');
            logger.info('='.repeat(80));
            await this.migrateBanks(session);
            await this.migratePockets(session);

            logger.success('FASE 6 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase7() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 7: MIGRANDO GASTOS');
            logger.info('='.repeat(80));
            await this.migrateVariableExpenses(session);

            logger.success('FASE 7 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migratePhase8() {
        const session = undefined; //await this.v4Connection.startSession();
        try {

            logger.info('='.repeat(80));
            logger.info('FASE 8: MIGRANDO CIERRES');
            logger.info('='.repeat(80));
            await this.migrateDailyCashClose(session);
            await this.migrateTotalDailyCashClose(session);

            logger.success('FASE 8 COMPLETADA');
        } finally {
            //await session.endSession();
        }
    }

    async migrateCompany(session) {
        try {
            logger.info('Migrando empresa...');
            console.log('migrateCompany - this.companyId type:', typeof this.companyId, this.companyId);

            // Usar el driver nativo de MongoDB para V3 en lugar de mongoose
            const { ObjectId } = require('mongodb');
            const businessCollection = this.v3Connection.db.collection('businesses');
            const CompanyModel = this.v4Connection.model('Company');

            // Consultar usando el driver nativo y convertir inmediatamente a JSON
            let business = await businessCollection.findOne({ _id: new ObjectId(this.companyId) });
            console.log('business retrieved from native driver');
            if (!business) throw new Error('Empresa no encontrada en V3');
            // Convertir INMEDIATAMENTE a JSON puro para eliminar TODOS los ObjectIds de V3
            business = JSON.parse(JSON.stringify(business));
            console.log('business converted to pure JSON, _id type:', typeof business._id, business._id);

            // Convertir a objeto plano para evitar conflictos de BSON
            const plainBusiness = cleanV3Document(business);
            console.log('plainBusiness._id type:', typeof plainBusiness._id, plainBusiness._id);
            const transformed = companyMapper.transform(plainBusiness);
            console.log('transformed._id type:', typeof transformed._id, transformed._id);
            console.log('transformed keys:', Object.keys(transformed));

            // Inspeccionar TODOS los valores del objeto transformed
            console.log('\n=== INSPECCIONANDO OBJETO TRANSFORMED ===');
            for (const [key, value] of Object.entries(transformed)) {
                const valueType = typeof value;
                const valueConstructor = value?.constructor?.name || 'null';
                console.log(`  ${key}: type=${valueType}, constructor=${valueConstructor}, value=${JSON.stringify(value)?.substring(0, 50)}`);
            }
            console.log('=== FIN INSPECCIÓN ===\n');

            const validation = companyMapper.validate(transformed);

            if (!validation.valid) {
                logger.error(`Empresa omitida: ${validation.errors.join(', ')}`);
                return;
            }

            await CompanyModel.create([transformed], { session });
            logger.success(`Empresa migrada: ${transformed.name}`);
            this.migratedCollections.push({ v3Name: 'Business', v4Name: 'Company' });
        } catch (error) {
            logger.error('Error al migrar empresa', error);
        }
    }

    async migrateCompanyConfig(session) {
        try {
            logger.info('Migrando configuración de empresa...');
            const BusinessSettingModelV3 = this.v3Connection.db.collection('BusinessSetting');
            const CompanyConfigModelV4 = this.v4Connection.model('CompanyConfig');

            const setting = await BusinessSettingModelV3.findOne({ business: this.companyId });

            if (!setting) {
                logger.warning('No se encontró configuración en V3, creando configuración por defecto');

                // Crear configuración por defecto si no existe en V3
                const defaultConfig = {
                    company: this.companyId,
                    pos: '679b9e11ddc9c880afc015be', // RETAIL_1
                    is_electronic_billing_active: false,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                await CompanyConfigModelV4.create(defaultConfig);
                logger.success('Configuración por defecto creada');
                this.migratedCollections.push({ v3Name: 'BusinessSetting', v4Name: 'CompanyConfig' });
                return;
            }

            // ID del POS por defecto: RETAIL_1
            const defaultPosId = '679b9e11ddc9c880afc015be';

            // Convertir a objeto plano para evitar conflictos de BSON
            const plainSetting = cleanV3Document(setting);
            const transformed = companyConfigMapper.transform(plainSetting, defaultPosId);
            const validation = companyConfigMapper.validate(transformed);

            if (validation.valid) {
                await CompanyConfigModelV4.create([transformed], { session });
                logger.success('Configuración de empresa migrada');
            } else {
                logger.error(`Configuración omitida: ${validation.errors.join(', ')}`);
            }

            this.migratedCollections.push({ v3Name: 'BusinessSetting', v4Name: 'CompanyConfig' });
        } catch (error) {
            logger.error('Error al migrar configuración', error);
        }
    }

    async migrateBanks(session) {
        try {
            logger.info('Migrando bancos...');
            const { ObjectId } = require('mongodb');
            const BanksModelV3 = this.v3Connection.db.collection('banks');
            const BankModelV4 = this.v4Connection.model('Bank');
            const UsersModelV4 = this.v4Connection.model('Users');

            const banks = await BanksModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${banks.length} bancos`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId }).session(session);

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de bancos');
                logger.warning('Los bancos se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const bank of banks) {
                const plainBank = cleanV3Document(bank);
                const transformed = bankMapper.transform(plainBank, firstUser);
                const validation = bankMapper.validate(transformed);

                if (validation.valid) {
                    await BankModelV4.create([transformed], { session });
                    idMapper.set('Bank', bank._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Banco ${bank._id} (${bank.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${banks.length} bancos migrados`);
            this.migratedCollections.push({ v3Name: 'Banks', v4Name: 'Bank' });
        } catch (error) {
            logger.error('Error al migrar bancos', error);
        }
    }

    async migratePockets(session) {
        try {
            logger.info('Migrando bolsillos/cajas...');
            const { ObjectId } = require('mongodb');
            const PocketModelV4 = this.v4Connection.model('Pocket');
            let migrated = 0;

            // Solo migrar DynamicBoxes (ignorar MasterBox)
            try {
                const DynamicBoxesModelV3 = this.v3Connection.db.collection('dynamicBoxes');
                const dynamicBoxes = await DynamicBoxesModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
                logger.info(`Encontradas ${dynamicBoxes.length} cajas dinámicas`);

                for (const box of dynamicBoxes) {
                    const plainBox = cleanV3Document(box);
                    const transformed = pocketMapper.transform(plainBox);
                    const validation = pocketMapper.validate(transformed);

                    if (validation.valid) {
                        await PocketModelV4.create([transformed], { session });
                        idMapper.set('Pocket', box._id.toString(), transformed._id);
                        migrated++;
                    } else {
                        logger.warning(`Caja ${box._id} (${box.name}) omitida: ${validation.errors.join(', ')}`);
                    }
                }
            } catch (error) {
                logger.warning('No se encontraron cajas dinámicas en V3');
            }

            logger.success(`${migrated} bolsillos/cajas migrados`);
            this.migratedCollections.push({ v3Name: 'DynamicBoxes', v4Name: 'Pocket' });
        } catch (error) {
            logger.error('Error al migrar bolsillos', error);
        }
    }

    async migrateCategories(session) {
        try {
            logger.info('Migrando categorías...');
            const { ObjectId } = require('mongodb');
            const CategoriesModelV3 = this.v3Connection.db.collection('categories');
            const CategoryModelV4 = this.v4Connection.model('Category');
            const UsersModelV4 = this.v4Connection.model('Users');

            const categories = await CategoriesModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontradas ${categories.length} categorías`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: new ObjectId(this.companyId) }).session(session);

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de categorías');
                logger.warning('Las categorías se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const category of categories) {
                const plainCategory = cleanV3Document(category);
                const transformed = categoryMapper.transform(plainCategory, firstUser);
                const validation = categoryMapper.validate(transformed);

                if (validation.valid) {
                    await CategoryModelV4.create([transformed], { session });
                    idMapper.set('Category', category._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Categoría ${category._id} (${category.name}) omitida: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${categories.length} categorías migradas`);
            this.migratedCollections.push({ v3Name: 'Categories', v4Name: 'Category' });
        } catch (error) {
            logger.error('Error al migrar categorías', error);
        }
    }

    async migratePackaging(session) {
        try {
            logger.info('Migrando empaques...');
            const { ObjectId } = require('mongodb');
            const PackagingModelV3 = this.v3Connection.db.collection('packaging');
            const PackagingModelV4 = this.v4Connection.model('Packaging');

            const packagings = await PackagingModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${packagings.length} empaques en V3`);

            let migrated = 0;

            // Buscar si existe un paquete llamado "UNIDAD" en V3
            const unidadPackaging = packagings.find(p =>
                p.name && p.name.toUpperCase().trim() === 'UNIDAD'
            );

            if (unidadPackaging) {
                // Si existe "UNIDAD" en V3, migrarlo primero
                logger.info('Encontrado empaque "UNIDAD" en V3, migrándolo...');
                const plainPackaging = cleanV3Document(unidadPackaging);
                const transformed = packagingMapper.transform(plainPackaging);
                const validation = packagingMapper.validate(transformed);

                if (validation.valid) {
                    await PackagingModelV4.create([transformed], { session });
                    idMapper.set('Packaging', unidadPackaging._id.toString(), transformed._id);
                    migrated++;
                    logger.success('Empaque "UNIDAD" migrado desde V3');
                } else {
                    logger.warning(`Empaque UNIDAD de V3 inválido: ${validation.errors.join(', ')}`);
                }
            } else {
                // Si no existe "UNIDAD" en V3, crearlo
                logger.info('No se encontró empaque "UNIDAD" en V3, creando uno por defecto...');
                const defaultPackaging = packagingMapper.createDefault(this.companyId);
                await PackagingModelV4.create([defaultPackaging], { session });
                idMapper.set('Packaging', 'default_unidad', defaultPackaging._id);
                migrated++;
                logger.success('Empaque por defecto "UNIDAD" creado');
            }

            // Migrar el resto de empaques (excluyendo "UNIDAD" si ya se migró)
            const otherPackagings = packagings.filter(p =>
                !p.name || p.name.toUpperCase().trim() !== 'UNIDAD'
            );

            if (otherPackagings.length > 0) {
                logger.info(`Migrando ${otherPackagings.length} empaques adicionales...`);
                for (const packaging of otherPackagings) {
                    const plainPackaging = cleanV3Document(packaging);
                    const transformed = packagingMapper.transform(plainPackaging);
                    const validation = packagingMapper.validate(transformed);

                    if (validation.valid) {
                        await PackagingModelV4.create([transformed], { session });
                        idMapper.set('Packaging', packaging._id.toString(), transformed._id);
                        migrated++;
                    } else {
                        logger.warning(`Empaque ${packaging._id} (${packaging.name}) omitido: ${validation.errors.join(', ')}`);
                    }
                }
            }

            logger.success(`${migrated} empaque(s) migrado(s) en total`);
            this.migratedCollections.push({ v3Name: 'Packaging', v4Name: 'Packaging' });
        } catch (error) {
            logger.error('Error al migrar empaques', error);
        }
    }

    async migrateHauliers(session) {
        try {
            logger.info('Migrando transportistas...');
            const { ObjectId } = require('mongodb');
            const HauliersModelV3 = this.v3Connection.db.collection('hauliers');
            const HauliersModelV4 = this.v4Connection.model('Hauliers');

            const hauliers = await HauliersModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${hauliers.length} transportistas`);

            let migrated = 0;
            for (const haulier of hauliers) {
                const plainHaulier = cleanV3Document(haulier);
                const transformed = haulierMapper.transform(plainHaulier);
                const validation = haulierMapper.validate(transformed);

                if (validation.valid) {
                    await HauliersModelV4.create([transformed], { session });
                    idMapper.set('Hauliers', haulier._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Transportista ${haulier._id} (${haulier.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${hauliers.length} transportistas migrados`);
            this.migratedCollections.push({ v3Name: 'Hauliers', v4Name: 'Hauliers' });
        } catch (error) {
            logger.error('Error al migrar transportistas', error);
        }
    }

    async migrateProviders(session) {
        try {
            logger.info('Migrando proveedores...');
            const { ObjectId } = require('mongodb');
            const ProviderModelV3 = this.v3Connection.db.collection('providers');
            const ProviderModelV4 = this.v4Connection.model('Provider');
            const UsersModelV4 = this.v4Connection.model('Users');

            const providers = await ProviderModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${providers.length} proveedores`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId }).session(session);

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de proveedores');
                logger.warning('Los proveedores se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const provider of providers) {
                const plainProvider = cleanV3Document(provider);
                const transformed = providerMapper.transform(plainProvider, firstUser);
                const validation = providerMapper.validate(transformed);

                if (validation.valid) {
                    await ProviderModelV4.create([transformed], { session });
                    idMapper.set('Provider', provider._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Proveedor ${provider._id} (${provider.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${providers.length} proveedores migrados`);
            this.migratedCollections.push({ v3Name: 'Provider', v4Name: 'Provider' });
        } catch (error) {
            logger.error('Error al migrar proveedores', error);
        }
    }

    async migrateCustomers(session) {
        try {
            logger.info('Migrando clientes...');
            const { ObjectId } = require('mongodb');
            const CustomersModelV3 = this.v3Connection.db.collection('customers');
            const CustomerModelV4 = this.v4Connection.model('Customer');

            const customers = await CustomersModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${customers.length} clientes`);

            let migrated = 0;
            const nameCount = {}; // Rastrear nombres duplicados

            // Primero, identificar duplicados en V3
            const nameOccurrences = {};
            for (const customer of customers) {
                const name = customer.name || '';
                nameOccurrences[name] = (nameOccurrences[name] || 0) + 1;
            }

            // Mostrar duplicados encontrados
            const duplicates = Object.entries(nameOccurrences).filter(([name, count]) => count > 1);
            if (duplicates.length > 0) {
                logger.info(`Encontrados ${duplicates.length} nombres duplicados:`);
                duplicates.forEach(([name, count]) => {
                    logger.info(`  - "${name}": ${count} ocurrencias`);
                });
            }

            // Contador para asignar sufijos a duplicados
            const nameSuffixCounter = {};

            for (const customer of customers) {
                const plainCustomer = cleanV3Document(customer);
                const transformed = customerMapper.transform(plainCustomer);

                const validation = customerMapper.validate(transformed);

                if (!validation.valid) {
                    logger.warning(`Cliente ${customer._id} (${customer.name}) omitido: ${validation.errors.join(', ')}`);
                    continue;
                }

                // Si el nombre está duplicado en V3, agregar sufijo
                const originalNameV3 = customer.name || ''; // Usar el nombre ORIGINAL de V3
                const transformedName = transformed.name;

                if (nameOccurrences[originalNameV3] > 1) {
                    nameSuffixCounter[originalNameV3] = (nameSuffixCounter[originalNameV3] || 0) + 1;
                    console.log(`Procesando "${originalNameV3}": contador=${nameSuffixCounter[originalNameV3]}`);
                    if (nameSuffixCounter[originalNameV3] > 1) {
                        transformed.name = `${transformedName} (${nameSuffixCounter[originalNameV3]})`;
                        logger.warning(`Cliente duplicado renombrado: "${transformedName}" → "${transformed.name}"`);
                    }
                }

                await CustomerModelV4.create([transformed], { session });
                idMapper.set('Customer', customer._id.toString(), transformed._id);
                migrated++;
            }

            logger.success(`${migrated}/${customers.length} clientes migrados`);
            this.migratedCollections.push({ v3Name: 'Customers', v4Name: 'Customer' });
        } catch (error) {
            logger.error('Error al migrar clientes', error);
        }
    }

    async migrateProducts(session) {
        try {
            logger.info('Migrando productos...');
            const { ObjectId } = require('mongodb');
            const ProductModelV3 = this.v3Connection.db.collection('products');
            const ProductModelV4 = this.v4Connection.model('Product');

            const products = await ProductModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${products.length} productos`);

            // ✅ PASO 1: Transformar TODOS los productos primero para obtener los nombres finales
            const transformedProducts = [];
            for (const product of products) {
                const plainProduct = cleanV3Document(product);
                const transformed = productMapper.transform(plainProduct);
                transformedProducts.push({ original: product, transformed });
            }

            // ✅ PASO 2: Detectar duplicados usando los nombres TRANSFORMADOS
            const nameOccurrences = {};
            for (const { transformed } of transformedProducts) {
                const name = transformed.name || '';
                nameOccurrences[name] = (nameOccurrences[name] || 0) + 1;
            }

            // Mostrar duplicados encontrados
            const duplicates = Object.entries(nameOccurrences).filter(([name, count]) => count > 1);
            if (duplicates.length > 0) {
                logger.info(`Encontrados ${duplicates.length} nombres de productos duplicados (después de transformación)`);
            }

            // ✅ PASO 3: Insertar productos con sufijos si hay duplicados
            const nameSuffixCounter = {};
            let migrated = 0;
            let consecutiveCounter = 1;

            const pendingCompounds = [];

            for (let i = 0; i < transformedProducts.length; i++) {
                const { original: product, transformed: originalTransformed } = transformedProducts[i];

                // ✅ Crear una COPIA del objeto transformado para evitar modificar el original
                const transformed = { ...originalTransformed };

                // RECALCULAR CONSECUTIVO automáticamente
                transformed.consecutive = consecutiveCounter;
                consecutiveCounter++;

                // MANEJAR NOMBRES DUPLICADOS con índice numérico
                const transformedName = originalTransformed.name || ''; // Usar el nombre ORIGINAL para la comparación
                if (nameOccurrences[transformedName] > 1) {
                    nameSuffixCounter[transformedName] = (nameSuffixCounter[transformedName] || 0) + 1;
                    // Agregar sufijo desde el PRIMER duplicado
                    transformed.name = `${transformedName} (${nameSuffixCounter[transformedName]})`;
                    logger.info(`Producto duplicado renombrado: "${transformedName}" → "${transformed.name}"`);
                }

                const validation = productMapper.validate(transformed);

                if (validation.valid) {
                    await ProductModelV4.create([transformed], { session });
                    idMapper.set('Product', product._id.toString(), transformed._id);
                    migrated++;
                    try {
                        if (product && product.compound && product.productParent) {
                            let units = 1;
                            if (product.packaging && typeof product.packaging.quantity === 'number' && product.packaging.quantity > 0) {
                                units = product.packaging.quantity;
                            }
                            const toIdStr = (v) => {
                                if (!v) return null;
                                if (v._id) v = v._id;
                                if (v.$oid) return String(v.$oid);
                                return v.toString ? v.toString() : String(v);
                            };
                            const compoundV3Id = toIdStr(product._id);
                            const parentV3Id = toIdStr(product.productParent);
                            if (compoundV3Id && parentV3Id) {
                                pendingCompounds.push({ compoundV3Id, parentV3Id, units });
                                logger.info(`Producto compuesto registrado: ${product.name} (${compoundV3Id}) → parent: ${parentV3Id}, units: ${units}`);
                            } else {
                                logger.warning(`Producto compuesto sin IDs válidos: compound=${compoundV3Id} parent=${parentV3Id}`);
                            }
                        }
                    } catch (e) {
                        logger.warning(`No se pudo registrar pendiente compuesto para producto ${product?._id}: ${e.message}`);
                    }
                } else {
                    logger.warning(`Producto ${product._id} (${product.name}) omitido: ${validation.errors.join(', ')}`);
                }

                // Mostrar progreso cada 50 productos
                if ((i + 1) % 50 === 0) {
                    logger.progress(i + 1, products.length, 'Productos');
                }
            }

            let recipesLinked = 0;
            for (const p of pendingCompounds) {
                try {
                    // Usar los mismos ObjectId de V3 (en V4 se conservan los _id)
                    const compoundV4Id = new ObjectId(p.compoundV3Id);
                    const parentV4Id = new ObjectId(p.parentV3Id);

                    const res = await ProductModelV4.updateOne(
                        { _id: compoundV4Id },
                        { $set: { recipes: [{ item_id: parentV4Id, units: p.units }] } },
                        { session }
                    );
                    if (res.modifiedCount > 0 || res.matchedCount > 0) {
                        recipesLinked++;
                    } else {
                        logger.warning(`No se encontró producto compuesto para enlazar receta: compound=${p.compoundV3Id}`);
                    }
                } catch (e) {
                    logger.warning(`Error al enlazar receta compuesto (compound=${p.compoundV3Id}): ${e.message}`);
                }
            }

            logger.success(`${migrated}/${products.length} productos migrados`);
            logger.success(`Consecutivos recalculados del 1 al ${consecutiveCounter - 1}`);
            if (pendingCompounds.length > 0) {
                logger.success(`${recipesLinked}/${pendingCompounds.length} productos compuestos enlazados con recetas`);
            }
            this.migratedCollections.push({ v3Name: 'Product', v4Name: 'Product' });

            // Post-fix: reparar recetas de compuestos tomando datos de V3 (por si quedaron faltantes)
            const repairResult = await this.repairCompoundRecipes(session);
            if (repairResult && repairResult.total > 0) {
                logger.success(`Post-fix: ${repairResult.fixed}/${repairResult.total} recetas de compuestos reparadas`);
            }

        } catch (error) {
            logger.error('Error al migrar productos', error);
        }
    }

    async repairCompoundRecipes(session) {
        try {
            logger.info('Reparando recetas de productos compuestos basadas en V3...');
            const { ObjectId } = require('mongodb');
            const ProductModelV3 = this.v3Connection.db.collection('products');
            const ProductModelV4 = this.v4Connection.model('Product');

            const compounds = await ProductModelV3.find({
                business: new ObjectId(this.companyId),
                compound: true,
                productParent: { $ne: null }
            }).project({ _id: 1, productParent: 1, packaging: 1 }).toArray();

            let fixed = 0;
            let total = compounds.length;

            for (const c of compounds) {
                try {
                    let units = 1;
                    if (c.packaging && typeof c.packaging.quantity === 'number' && c.packaging.quantity > 0) {
                        units = c.packaging.quantity;
                    }

                    const toId = (v) => {
                        if (!v) return null;
                        if (v._id) v = v._id;
                        if (v.$oid) return new ObjectId(String(v.$oid));
                        return new ObjectId(v);
                    };

                    const childId = toId(c._id);
                    const parentId = toId(c.productParent);
                    if (!childId || !parentId) continue;

                    const res = await ProductModelV4.updateOne(
                        { _id: childId, company: this.companyId },
                        { $set: { recipes: [{ item_id: parentId, units }] } },
                        { session }
                    );
                    if (res.modifiedCount > 0 || res.matchedCount > 0) fixed++;
                } catch (e) {
                    logger.warning(`No se pudo reparar receta de compuesto ${c?._id}: ${e.message}`);
                }
            }

            return { fixed, total };
        } catch (error) {
            logger.error('Error reparando recetas de compuestos', error);
            return { fixed: 0, total: 0 };
        }
    }

// ...
    async migratePurchases(session) {
        try {
            logger.info('Migrando compras...');
            const { ObjectId } = require('mongodb');
            const PurchasesModelV3 = this.v3Connection.db.collection('purchases');
            const HistoryPurchasedProductsModelV3 = this.v3Connection.db.collection('historyPurchasedProducts');
            const PurchaseModelV4 = this.v4Connection.model('Purchase');
            const PurchaseLineModelV4 = this.v4Connection.model('PurchaseLine');

            const purchases = await PurchasesModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontradas ${purchases.length} compras`);

            let migrated = 0;
            let linesCreated = 0;

            for (let purchaseIndex = 0; purchaseIndex < purchases.length; purchaseIndex++) {
                const purchase = purchases[purchaseIndex];

                // Crear una transacción separada para cada compra
                const purchaseSession = await this.v4Connection.startSession();

                try {
                    await purchaseSession.withTransaction(async () => {
                        // Convertir purchase a objeto plano
                        const plainPurchase = cleanV3Document(purchase);

                        // Obtener los items de esta compra
                        const items = await HistoryPurchasedProductsModelV3.find({
                            purchaseId: purchase._id
                        }).toArray();

                        const plainPurchasedProducts = items.map(p => cleanV3Document(p));

                        // Usar plainPurchase en lugar de purchase
                        // IMPORTANTE: transformPurchase necesita los items para calcular el IVA correctamente
                        const transformedPurchase = purchaseMapper.transformPurchase(plainPurchase, plainPurchasedProducts);
                        const transformedLines = purchaseMapper.transformPurchaseLines(plainPurchase, plainPurchasedProducts);
                        const validationPurchase = purchaseMapper.validatePurchase(transformedPurchase);

                        if (!validationPurchase.valid) {
                            logger.warning(`Compra ${purchase._id} omitida: ${validationPurchase.errors.join(', ')}`);
                            return; // Salir de la transacción sin hacer nada
                        }

                        const validationLines = purchaseMapper.validatePurchaseLines(transformedLines);

                        if (!validationLines.valid) {
                            logger.warning(`Compra ${purchase._id} omitida (líneas inválidas): ${validationLines.errors.join(', ')}`);
                            return; // Salir de la transacción sin hacer nada
                        }

                        // Crear las líneas de compra primero (dentro de la transacción)
                        const createdLineIds = [];
                        for (let i = 0; i < transformedLines.length; i++) {
                            const line = transformedLines[i];
                            const createdLine = await PurchaseLineModelV4.create([line], { session: purchaseSession });
                            createdLineIds.push(createdLine[0]._id);
                            linesCreated++;
                        }

                        // Agregar las referencias de las líneas a la compra
                        transformedPurchase.purchase_lines = createdLineIds;

                        // Crear la compra
                        await PurchaseModelV4.create([transformedPurchase], { session: purchaseSession });
                        idMapper.set('Purchase', purchase._id.toString(), transformedPurchase._id);
                        migrated++;
                    });

                    // Mostrar progreso cada 10 compras
                    if ((purchaseIndex + 1) % 10 === 0) {
                        logger.progress(purchaseIndex + 1, purchases.length, 'Compras');
                    }
                } catch (error) {
                    logger.error(`Error al migrar compra ${purchase._id}:`);
                    logger.error(`  Mensaje: ${error.message}`);
                    logger.error(`  Código: ${error.code}`);
                    logger.error(`  Nombre: ${error.name}`);
                } finally {
                    await purchaseSession.endSession();
                }
            }

            logger.success(`${migrated}/${purchases.length} compras migradas`);
            logger.success(`${linesCreated} líneas de compra creadas`);
            // Agregar ambas colecciones por separado para validación
            this.migratedCollections.push({ v3Name: 'Purchases', v4Name: 'Purchase' });
            this.migratedCollections.push({ v3Name: 'HistoryPurchasedProducts', v4Name: 'PurchaseLine' });
        } catch (error) {
            logger.error('Error al migrar compras', error);
        }
    }

    async migratePurchasePayments(session) {
        try {
            logger.info('Migrando pagos de compras...');
            const { ObjectId } = require('mongodb');
            const PurchasePaymentHistoryModelV3 = this.v3Connection.db.collection('purchasePaymentHistory');
            const PurchasePaymentsModelV4 = this.v4Connection.model('PurchasePayments');
            const TypePaymentsModeModelV4 = this.v4Connection.model('TypePaymentsMode');
            const UsersModelV4 = this.v4Connection.model('Users');

            const payments = await PurchasePaymentHistoryModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${payments.length} pagos de compras`);

            // Obtener método de pago por defecto (Efectivo)
            let defaultPaymentMethod = await TypePaymentsModeModelV4.findOne({ 
                $or: [
                    { name: 'Efectivo' },
                    { value: 'cash' },
                    { name: /efectivo/i }
                ]
            });

            if (!defaultPaymentMethod) {
                logger.warning('No se encontró método de pago "Efectivo", usando el primero disponible');
                defaultPaymentMethod = await TypePaymentsModeModelV4.findOne();
            }

            if (!defaultPaymentMethod) {
                logger.error('No se encontró ningún método de pago en V4');
                return;
            }

            // Obtener usuario por defecto para registered_by
            const defaultUser = await UsersModelV4.findOne({ company: this.companyId }).session(session);
            if (!defaultUser) {
                logger.warning('No se encontró usuario por defecto para pagos de compras');
            }

            let migrated = 0;
            const PurchaseModelV4 = this.v4Connection.model('Purchase');
            
            for (const payment of payments) {
                const plainPayment = cleanV3Document(payment);
                const transformed = purchasePaymentMapper.transform(plainPayment, defaultPaymentMethod, defaultUser);
                const validation = purchasePaymentMapper.validate(transformed);

                if (validation.valid) {
                    // Crear el pago
                    await PurchasePaymentsModelV4.create([transformed], { session });
                    idMapper.set('PurchasePayment', payment._id.toString(), transformed._id);
                    
                    // ✅ ACTUALIZAR LA COMPRA: Agregar el pago al array purchase_payments
                    if (transformed.purchase_id) {
                        try {
                            await PurchaseModelV4.updateOne(
                                { _id: transformed.purchase_id },
                                { $addToSet: { purchase_payments: transformed._id } },
                                { session }
                            );
                        } catch (updateError) {
                            logger.warning(`No se pudo actualizar compra ${transformed.purchase_id} con pago ${transformed._id}: ${updateError.message}`);
                        }
                    }
                    
                    migrated++;
                } else {
                    logger.warning(`Pago ${payment._id} omitido: ${validation.errors.join(', ')}`);
                    // Logging adicional para diagnóstico
                    logger.debug(`  - purchase_id: ${transformed.purchase_id}`);
                    logger.debug(`  - payment_channel._id: ${transformed.payment_channel?._id}`);
                    logger.debug(`  - registered_by._id: ${transformed.registered_by?._id}`);
                    logger.debug(`  - means_of_payment._id: ${transformed.means_of_payment?._id}`);
                }
            }

            logger.success(`${migrated}/${payments.length} pagos de compras migrados`);
            this.migratedCollections.push({ v3Name: 'PurchasePaymentHistory', v4Name: 'PurchasePayments' });
        } catch (error) {
            logger.error('Error al migrar pagos de compras', error);
        }
    }

    async migrateInvoices(session) {
        try {
            logger.info('Migrando ventas...');
            const { ObjectId } = require('mongodb');
            const SaleModelV3 = this.v3Connection.db.collection('sales');
            const ProductSalesHistoryModelV3 = this.v3Connection.db.collection('productSalesHistory');
            const InvoicesModelV4 = this.v4Connection.model('Invoices');
            const InvoiceLinesModelV4 = this.v4Connection.model('InvoiceLines');

            const sales = await SaleModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontradas ${sales.length} ventas`);

            let migrated = 0;

            // Migrar cada factura en su propia transacción para evitar WriteConflict
            for (let i = 0; i < sales.length; i++) {
                const sale = sales[i];

                // Crear una transacción separada para cada factura
                const invoiceSession = await this.v4Connection.startSession();

                try {
                    await invoiceSession.withTransaction(async () => {
                        const plainSale = cleanV3Document(sale);

                        // Obtener los items de ProductSalesHistory para esta venta
                        const productSalesHistory = await ProductSalesHistoryModelV3.find({
                            saleId: sale._id,
                            business: new ObjectId(this.companyId)
                        }).toArray();

                        const plainProductSalesHistory = productSalesHistory.map(p => cleanV3Document(p));

                        // Transformar factura
                        const transformedInvoice = invoiceMapper.transformInvoice(plainSale);
                        const transformedLines = invoiceMapper.transformInvoiceLines(plainSale, plainProductSalesHistory);
                        const invoiceValidation = invoiceMapper.validateInvoice(transformedInvoice);

                        if (!invoiceValidation.valid) {
                            logger.warning(`Venta ${sale._id} omitida: ${invoiceValidation.errors.join(', ')}`);
                            return; // Salir sin hacer nada
                        }

                        const linesValidation = invoiceMapper.validateInvoiceLines(transformedLines);

                        if (!linesValidation.valid) {
                            logger.warning(`Líneas de venta ${sale._id} omitidas: ${linesValidation.errors.join(', ')}`);
                            return; // Salir sin hacer nada
                        }

                        // Verificar duplicado por company + order_number y omitir si existe
                        if (transformedInvoice.invoice_type === 'order' && typeof transformedInvoice.order_number === 'number') {
                            const existing = await InvoicesModelV4
                                .findOne({ company: new ObjectId(this.companyId), order_number: transformedInvoice.order_number })
                                .session(invoiceSession)
                                .lean();

                            if (existing) {
                                logger.warning(`Venta ${sale._id} omitida: ya existe factura con order_number=${transformedInvoice.order_number} (V4=${existing._id})`);
                                // Mapear el ID para que pagos posteriores apunten a la factura existente
                                idMapper.set('Invoice', sale._id.toString(), existing._id);
                                return; // Salir sin insertar líneas ni factura
                            }
                        }

                        // Verificar duplicado por company + remission_number y omitir si existe
                        if (transformedInvoice.invoice_type === 'remission' && typeof transformedInvoice.remission_number === 'number') {
                            const existingRem = await InvoicesModelV4
                                .findOne({ company: new ObjectId(this.companyId), remission_number: transformedInvoice.remission_number })
                                .session(invoiceSession)
                                .lean();

                            if (existingRem) {
                                logger.warning(`Venta ${sale._id} omitida: ya existe remisión=${transformedInvoice.remission_number} (V4=${existingRem._id})`);
                                idMapper.set('Invoice', sale._id.toString(), existingRem._id);
                                return; // Salir sin insertar líneas ni factura
                            }
                        }

                        // ✅ CAMBIO CLAVE: Insertar líneas PRIMERO y obtener sus IDs
                        const lineIds = [];
                        if (transformedLines.length > 0) {
                            const createdLines = await InvoiceLinesModelV4.insertMany(transformedLines, { session: invoiceSession });
                            // insertMany retorna un array con los documentos insertados
                            lineIds.push(...createdLines.map(line => line._id));
                        }

                        // ✅ Agregar los IDs de las líneas al array invoice_lines de la factura
                        transformedInvoice.invoice_lines = lineIds;

                        // ✅ Ahora crear la factura con las referencias a las líneas (manejar duplicados defensivamente)
                        try {
                            await InvoicesModelV4.create([transformedInvoice], { session: invoiceSession });

                            // Guardar el mapeo de IDs para que los pagos puedan encontrar la factura
                            idMapper.set('Invoice', sale._id.toString(), transformedInvoice._id);
                            migrated++;
                        } catch (e) {
                            if (e && e.code === 11000) {
                                // Duplicado: buscar existente según tipo y mapear
                                if (transformedInvoice.invoice_type === 'order' && typeof transformedInvoice.order_number === 'number') {
                                    const existing = await InvoicesModelV4
                                        .findOne({ company: new ObjectId(this.companyId), order_number: transformedInvoice.order_number })
                                        .session(invoiceSession)
                                        .lean();
                                    if (existing) {
                                        idMapper.set('Invoice', sale._id.toString(), existing._id);
                                        return; // Salir de la transacción para esta venta
                                    }
                                }
                                if (transformedInvoice.invoice_type === 'remission' && typeof transformedInvoice.remission_number === 'number') {
                                    const existingRem = await InvoicesModelV4
                                        .findOne({ company: new ObjectId(this.companyId), remission_number: transformedInvoice.remission_number })
                                        .session(invoiceSession)
                                        .lean();
                                    if (existingRem) {
                                        idMapper.set('Invoice', sale._id.toString(), existingRem._id);
                                        return; // Salir de la transacción para esta venta
                                    }
                                }
                            }
                            throw e; // Re-lanzar si no pudimos manejar
                        }
                    });

                    // Mostrar progreso cada 50 facturas
                    if ((i + 1) % 50 === 0) {
                        logger.progress(i + 1, sales.length, 'Ventas');
                    }
                } catch (error) {
                    logger.error(`Error al migrar venta ${sale._id}:`);
                    logger.error(`  Mensaje: ${error.message}`);
                    logger.error(`  Código: ${error.code}`);
                    logger.error(`  Nombre: ${error.name}`);

                    // Si es un error de bulk write, mostrar detalles
                    if (error.writeErrors && error.writeErrors.length > 0) {
                        logger.error(`  WriteErrors:`);
                        error.writeErrors.forEach((we, idx) => {
                            logger.error(`    [${idx}] Código: ${we.code}, Mensaje: ${we.errmsg}`);
                            if (we.err && we.err.op) {
                                logger.error(`    [${idx}] Documento: ${JSON.stringify(we.err.op).substring(0, 200)}`);
                            }
                        });
                    }

                    if (error.code === 11000) {
                        logger.error(`  Clave duplicada: ${JSON.stringify(error.keyValue)}`);
                    }

                    // NO re-lanzar el error, solo continuar con la siguiente factura
                } finally {
                    await invoiceSession.endSession();
                }
            }

            logger.success(`${migrated}/${sales.length} ventas migradas`);
            this.migratedCollections.push({ v3Name: 'Sale', v4Name: 'Invoices' });
        } catch (error) {
            logger.error('Error al migrar ventas', error);
        }
    }

    async migrateInvoicePayments(session) {
        try {
            logger.info('Migrando pagos de ventas...');
            const { ObjectId } = require('mongodb');
            const SalesCreditHistoryModelV3 = this.v3Connection.db.collection('salesCreditHistory');
            const InvoicePaymentsModelV4 = this.v4Connection.model('InvoicePayments');
            const InvoicesModelV4 = this.v4Connection.model('Invoices');

            const payments = await SalesCreditHistoryModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${payments.length} pagos de ventas`);

            // Obtener método de pago por defecto (Efectivo)
            const TypePaymentsModeModelV4 = this.v4Connection.model('TypePaymentsMode');
            const defaultPaymentMethod = await TypePaymentsModeModelV4.findOne({ name: 'Efectivo' });

            if (!defaultPaymentMethod) {
                logger.warning('No se encontró el método de pago "Efectivo" en V4');
                logger.warning('Los pagos se migrarán sin método de pago');
            }

            let migrated = 0;
            let updated = 0;

            // Agrupar pagos por factura
            const paymentsByInvoice = new Map();

            for (const payment of payments) {
                const plainPayment = cleanV3Document(payment);
                const transformed = invoicePaymentMapper.transform(plainPayment, defaultPaymentMethod);
                const validation = invoicePaymentMapper.validate(transformed);

                if (validation.valid && transformed.invoice_id) {
                    const invoiceId = transformed.invoice_id.toString();
                    if (!paymentsByInvoice.has(invoiceId)) {
                        paymentsByInvoice.set(invoiceId, []);
                    }
                    paymentsByInvoice.get(invoiceId).push(transformed);
                } else if (!validation.valid) {
                    logger.warning(`Pago ${payment._id} omitido: ${validation.errors.join(', ')}`);
                } else {
                    logger.warning(`Pago ${payment._id} omitido: no tiene invoice_id`);
                }
            }

            logger.info(`Pagos agrupados en ${paymentsByInvoice.size} facturas`);

            // Procesar cada factura con sus pagos (sin transacción global)
            for (const [invoiceId, invoicePayments] of paymentsByInvoice) {
                try {
                    // Crear los pagos
                    const paymentIds = [];
                    for (const paymentData of invoicePayments) {
                        const createdPayment = await InvoicePaymentsModelV4.create(paymentData);
                        paymentIds.push(createdPayment._id);
                        migrated++;
                    }

                    // Actualizar la factura con los IDs de los pagos
                    const result = await InvoicesModelV4.updateOne(
                        { _id: new ObjectId(invoiceId) },
                        { $push: { invoice_payments: { $each: paymentIds } } }
                    );

                    if (result.modifiedCount > 0) {
                        updated++;
                    } else {
                        logger.warning(`No se pudo actualizar la factura ${invoiceId} con sus pagos`);
                    }
                } catch (error) {
                    logger.error(`Error al procesar pagos de factura ${invoiceId}:`);
                    logger.error(`  Mensaje: ${error.message}`);
                }
            }

            logger.success(`${migrated}/${payments.length} pagos de ventas migrados`);
            logger.success(`${updated}/${paymentsByInvoice.size} facturas actualizadas con pagos`);
            this.migratedCollections.push({ v3Name: 'SalesCreditHistory', v4Name: 'InvoicePayments' });
        } catch (error) {
            logger.error('Error al migrar pagos de ventas', error);
        }
    }

    async migrateDailyCashClose(session) {
        try {
            logger.info('Migrando cierres diarios...');
            const { ObjectId } = require('mongodb');
            const ClosingOfTheDayModelV3 = this.v3Connection.db.collection('closingOfTheDay');
            const DailyCashCloseModelV4 = this.v4Connection.model('DailyCashClose');
            const closes = await ClosingOfTheDayModelV3.find({ business: new ObjectId(this.companyId) }).toArray();

            let migrated = 0;
            for (const close of closes) {
                const plainClose = cleanV3Document(close);
                const transformed = dailyCashCloseMapper.transform(plainClose);
                if (dailyCashCloseMapper.validate(transformed).valid) {
                    await DailyCashCloseModelV4.create([transformed], { session });
                    migrated++;
                }
            }

            logger.success(`${migrated}/${closes.length} cierres diarios migrados`);
            this.migratedCollections.push({ v3Name: 'ClosingOfTheDay', v4Name: 'DailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres diarios', error);
        }
    }

    async migrateTotalDailyCashClose(session) {
        try {
            logger.info('Migrando cierres totales...');
            const { ObjectId } = require('mongodb');
            const FinancialClosureModelV3 = this.v3Connection.db.collection('financialClosure');
            const TotalDailyCashCloseModelV4 = this.v4Connection.model('TotalDailyCashClose');
            const UsersModelV4 = this.v4Connection.model('Users');

            const closures = await FinancialClosureModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${closures.length} cierres financieros`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId }).session(session);

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de cierres');
                logger.warning('Los cierres se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const closure of closures) {
                const plainClose = cleanV3Document(closure);
                const transformed = totalDailyCashCloseMapper.transform(plainClose, firstUser);
                const validation = totalDailyCashCloseMapper.validate(transformed);

                if (validation.valid) {
                    await TotalDailyCashCloseModelV4.create([transformed], { session });
                    idMapper.set('TotalDailyCashClose', closure._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Cierre financiero ${closure._id} omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${closures.length} cierres financieros migrados`);
            this.migratedCollections.push({ v3Name: 'FinancialClosure', v4Name: 'TotalDailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres financieros', error);
        }
    }

    async migrateVariableExpenses(session) {
        try {
            logger.info('Migrando gastos variables...');
            const { ObjectId } = require('mongodb');
            const VariableExpendsModelV3 = this.v3Connection.db.collection('variableExpends');
            const VariableExpenseModelV4 = this.v4Connection.model('VariableExpense');

            const expenses = await VariableExpendsModelV3.find({ business: new ObjectId(this.companyId) }).toArray();
            logger.info(`Encontrados ${expenses.length} gastos variables`);

            let migrated = 0;
            for (const expense of expenses) {
                const plainExpense = cleanV3Document(expense);
                const transformed = variableExpenseMapper.transform(plainExpense);
                const validation = variableExpenseMapper.validate(transformed);

                if (validation.valid) {
                    await VariableExpenseModelV4.create([transformed], { session });
                    idMapper.set('VariableExpense', expense._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Gasto ${expense._id} omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${expenses.length} gastos variables migrados`);
            this.migratedCollections.push({ v3Name: 'VariableExpends', v4Name: 'VariableExpense' });
        } catch (error) {
            logger.error('Error al migrar gastos variables', error);
        }
    }

    async migrateRoles(session) {
        try {
            logger.info('Migrando roles...');
            const { ObjectId } = require('mongodb');
            const rolesCollection = this.v3Connection.db.collection('roles');
            const RolesModelV4 = this.v4Connection.model('Roles');

            // Crear roles por defecto primero
            logger.info('Creando roles por defecto (Cajero y Vendedor)...');
            const defaultRoles = [
                {
                    _id: new ObjectId(),
                    company: new ObjectId(this.companyId),
                    name: 'Cajero',
                    internalName: 'cashier',
                    createdBy: 'system',
                    privileges: 'limited',
                    status: 'active',
                    permissions: [
                        'view_finances',
                        'view_customers',
                        'manage_cash',
                        'record_variable_expenses',
                        'view_products',
                        'view_sales',
                        'create_sales',
                        'print_last_invoice',
                        'see_sales_list',
                        'see_cash_raised',
                        'register_client',
                        'create_customers',
                        'view_restaurant',
                        'register_order_and_print',
                        'add_customer_to_invoice',
                        'add_custom_price_to_item',
                        'add_observation_to_item'
                    ],
                    isArchived: false,
                    createdAt: new Date(),
                    updatedAt: new Date()
                },
                {
                    _id: new ObjectId(),
                    company: new ObjectId(this.companyId),
                    name: 'Vendedor',
                    internalName: 'seller',
                    createdBy: 'system',
                    privileges: 'limited',
                    status: 'active',
                    permissions: [
                        'view_products',
                        'view_sales',
                        'apply_discounts',
                        'save_for_later',
                        'clean_biller',
                        'register_order',
                        'register_order_and_print',
                        'register_quote',
                        'print_last_invoice',
                        'show_profit_from_sale',
                        'see_order_list',
                        'see_sales_list',
                        'add_customer_to_invoice',
                        'add_custom_price_to_item',
                        'add_observation_to_item',
                        'register_client',
                        'go_to_order_reports',
                        'go_to_sale_reports',
                        'view_customers',
                        'create_customers',
                        'edit_customers',
                        'delete_customers',
                        'view_restaurant'
                    ],
                    isArchived: false,
                    createdAt: new Date(),
                    updatedAt: new Date()
                }
            ];

            console.log('Roles por defecto:', defaultRoles);

            // Crear roles por defecto
            await RolesModelV4.insertMany(defaultRoles, { session });

            // Guardar el ID del rol Vendedor para usarlo como default en empleados
            const sellerRole = defaultRoles.find(r => r.internalName === 'seller');
            idMapper.set('Role', 'default_seller', sellerRole._id);

            logger.success('Roles por defecto creados: Cajero y Vendedor');

            // Migrar roles existentes de V3
            let roles = await rolesCollection.find({ business: new ObjectId(this.companyId) }).toArray();
            roles = JSON.parse(JSON.stringify(roles));
            logger.info(`Encontrados ${roles.length} roles en V3`);

            let migrated = 0;
            for (const role of roles) {
                const plainRole = cleanV3Document(role);
                const transformed = roleMapper.transform(plainRole);
                const validation = roleMapper.validate(transformed);

                if (validation.valid) {
                    await RolesModelV4.create([transformed], { session });
                    idMapper.set('Role', role._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Rol ${role._id} (${role.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${roles.length} roles de V3 migrados + 2 roles por defecto`);
            this.migratedCollections.push({ v3Name: 'Roles', v4Name: 'Roles' });
        } catch (error) {
            logger.error('Error al migrar roles', error);
            throw error; // Re-lanzar para abortar la transacción correctamente
        }
    }

    async migrateEmployees(session) {
        try {
            logger.info('Migrando empleados...');
            const { ObjectId } = require('mongodb');
            const employeesCollection = this.v3Connection.db.collection('employees');
            const EmployeesModelV4 = this.v4Connection.model('Employees');

            let employees = await employeesCollection.find({ business: new ObjectId(this.companyId) }).toArray();
            employees = JSON.parse(JSON.stringify(employees));
            logger.info(`Encontrados ${employees.length} empleados`);

            // Obtener el ID del rol Vendedor por defecto
            const defaultSellerRoleId = idMapper.get('Role', 'default_seller');

            if (!defaultSellerRoleId) {
                logger.warning('No se encontró el rol Vendedor por defecto, los empleados sin rol no tendrán rol asignado');
            }

            let migrated = 0;
            let assignedDefaultRole = 0;

            for (const employee of employees) {
                const plainEmployee = cleanV3Document(employee);
                const transformed = employeeMapper.transform(plainEmployee);

                // Si el empleado no tiene rol, asignar el rol Vendedor por defecto
                if (!transformed.role && defaultSellerRoleId) {
                    transformed.role = defaultSellerRoleId;
                    assignedDefaultRole++;
                    logger.info(`Empleado ${employee.name || employee._id} sin rol, asignando rol Vendedor por defecto`);
                }

                const validation = employeeMapper.validate(transformed);

                if (validation.valid) {
                    await EmployeesModelV4.create([transformed], { session });
                    idMapper.set('Employees', employee._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Empleado ${employee._id} (${employee.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${employees.length} empleados migrados`);
            if (assignedDefaultRole > 0) {
                logger.success(`${assignedDefaultRole} empleados sin rol recibieron el rol Vendedor por defecto`);
            }
            this.migratedCollections.push({ v3Name: 'Employees', v4Name: 'Employees' });
        } catch (error) {
            logger.error('Error al migrar empleados', error);
        }
    }

    async migrateUsers(session) {
        try {
            logger.info('Migrando usuarios...');
            const { ObjectId } = require('mongodb');
            const BusinessModelV3 = this.v3Connection.db.collection('businesses');
            const UsersModelV3 = this.v3Connection.model('User');
            const UsersModelV4 = this.v4Connection.model('Users');

            // Obtener la empresa actual para encontrar su userId
            const business = await BusinessModelV3.findOne({ _id: new ObjectId(this.companyId) });

            if (!business) {
                logger.error('No se encontró la empresa en V3');
                return;
            }

            if (!business.userId) {
                logger.warning('La empresa no tiene userId asociado, no se migrará ningún usuario');
                return;
            }

            // Buscar solo el usuario que pertenece a esta empresa
            const user = await UsersModelV3.findById({ _id: business.userId });

            if (!user) {
                logger.warning(`No se encontró el usuario con ID ${business.userId}`);
                return;
            }

            logger.info(`Encontrado usuario: ${user.email || user.username || user._id}`);

            const plainUser = cleanV3Document(user);
            const transformed = userMapper.transform(plainUser, this.companyId);
            const validation = userMapper.validate(transformed);

            if (validation.valid) {
                try {
                    await UsersModelV4.create([transformed], { session });
                    idMapper.set('User', user._id.toString(), transformed._id);
                    logger.success('Usuario migrado exitosamente');
                } catch (error) {
                    // Si el usuario ya existe (email duplicado), intentar actualizar
                    if (error.code === 11000) {
                        logger.warning(`Usuario ${user.email} ya existe en V4, omitiendo...`);
                    } else {
                        logger.error(`Error al crear usuario ${user.email}: ${error.message}`);
                    }
                }
            } else {
                logger.warning(`Usuario ${user._id} (${user.email}) omitido: ${validation.errors.join(', ')}`);
            }

            this.migratedCollections.push({ v3Name: 'User', v4Name: 'Users' });
        } catch (error) {
            logger.error('Error al migrar usuarios', error);
        }
    }
    async migrateDailyCashCloses(session) {
        try {
            logger.info('Migrando cierres de caja diarios...');
            const ClosingOfTheDayModelV3 = this.v3Connection.db.collection('closingOfTheDay');
            const DailyCashCloseModelV4 = this.v4Connection.model('DailyCashClose');

            const closes = await ClosingOfTheDayModelV3.find({ business: this.companyId }).toArray();
            logger.info(`Encontrados ${closes.length} cierres de caja`);

            let migrated = 0;
            for (const close of closes) {
                const plainClose = cleanV3Document(close);
                const transformed = dailyCashCloseMapper.transform(plainClose);
                const validation = dailyCashCloseMapper.validate(transformed);

                if (validation.valid) {
                    await DailyCashCloseModelV4.create([transformed], { session });
                    idMapper.set('DailyCashClose', close._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Cierre ${close._id} omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${closes.length} cierres de caja migrados`);
            this.migratedCollections.push({ v3Name: 'ClosingOfTheDay', v4Name: 'DailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres de caja', error);
        }
    }
    async migrateTotalDailyCashCloses(session) {
        try {
            logger.info('Migrando cierres financieros totales...');
            const FinancialClosureModelV3 = this.v3Connection.db.collection('FinancialClosure');
            const TotalDailyCashCloseModelV4 = this.v4Connection.model('TotalDailyCashClose');
            const UsersModelV4 = this.v4Connection.model('Users');

            const closures = await FinancialClosureModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${closures.length} cierres financieros`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId }).session(session);

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de cierres');
                logger.warning('Los cierres se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const closure of closures) {
                const plainClose = cleanV3Document(closure);
                const transformed = totalDailyCashCloseMapper.transform(plainClose, firstUser);
                const validation = totalDailyCashCloseMapper.validate(transformed);

                if (validation.valid) {
                    await TotalDailyCashCloseModelV4.create([transformed], { session });
                    idMapper.set('TotalDailyCashClose', closure._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Cierre financiero ${closure._id} omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${closures.length} cierres financieros migrados`);
            this.migratedCollections.push({ v3Name: 'FinancialClosure', v4Name: 'TotalDailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres financieros', error);
        }
    }
}

module.exports = ClientMigration;
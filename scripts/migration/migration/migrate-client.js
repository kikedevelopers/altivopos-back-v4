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

class ClientMigration {
    constructor(companyId) {
        this.companyId = companyId;
        this.v3Connection = null;
        this.v4Connection = null;
        this.migratedCollections = [];
    }

    async run() {
        try {
            logger.startLog(this.companyId);
            logger.info(`Iniciando migración para Company ID: ${this.companyId}`);
            await this.connect();

            const preValidation = await preValidator.validateAll(this.v3Connection, this.v4Connection, this.companyId);
            if (!preValidation.valid) throw new Error('Validaciones pre-migración fallaron');

            await this.migratePhase1();
            await this.migratePhase2();
            await this.migratePhase3();
            await this.migratePhase4();
            await this.migratePhase5();
            await this.migratePhase6();
            await this.migratePhase7();
            await this.migratePhase8();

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

    async migratePhase1() {
        logger.info('='.repeat(80));
        logger.info('FASE 1: MIGRANDO DATOS MAESTROS');
        logger.info('='.repeat(80));
        await this.migrateCompany();
        await this.migrateCompanyConfig();
        await this.migrateRoles();
        await this.migrateEmployees();
        await this.migrateUsers();

    }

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

    async migratePhase3() {
        logger.info('='.repeat(80));
        logger.info('FASE 3: MIGRANDO PRODUCTOS');
        logger.info('='.repeat(80));
        await this.migrateProducts();
    }

    async migratePhase4() {
        logger.info('='.repeat(80));
        logger.info('FASE 4: MIGRANDO COMPRAS');
        logger.info('='.repeat(80));
        await this.migratePurchases();
        await this.migratePurchasePayments();
    }

    async migratePhase5() {
        logger.info('='.repeat(80));
        logger.info('FASE 5: MIGRANDO VENTAS');
        logger.info('='.repeat(80));
        await this.migrateInvoices();
    }

    async migratePhase6() {
        logger.info('='.repeat(80));
        logger.info('FASE 6: MIGRANDO CIERRES');
        logger.info('='.repeat(80));
        await this.migrateDailyCashClose();
        await this.migrateTotalDailyCashClose();
    }

    async migratePhase7() {
        logger.info('='.repeat(80));
        logger.info('FASE 7: MIGRANDO GASTOS');
        logger.info('='.repeat(80));
        await this.migrateVariableExpenses();
    }

    async migratePhase8() {
        logger.info('='.repeat(80));
        logger.info('FASE 8: MIGRANDO USUARIOS Y PERMISOS');
        logger.info('='.repeat(80));
        await this.migrateBanks();
        await this.migratePockets();
    }

    async migrateCompany() {
        try {
            logger.info('Migrando empresa...');
            const BusinessModel = this.v3Connection.model('Business');
            const CompanyModel = this.v4Connection.model('Company');

            const business = await BusinessModel.findById(this.companyId);
            if (!business) throw new Error('Empresa no encontrada en V3');

            const transformed = companyMapper.transform(business.toObject());
            const validation = companyMapper.validate(transformed);

            if (!validation.valid) {
                logger.error(`Empresa omitida: ${validation.errors.join(', ')}`);
                return;
            }

            await CompanyModel.create(transformed);
            logger.success(`Empresa migrada: ${transformed.name}`);
            this.migratedCollections.push({ v3Name: 'Business', v4Name: 'Company' });
        } catch (error) {
            logger.error('Error al migrar empresa', error);
        }
    }

    async migrateCompanyConfig() {
        try {
            logger.info('Migrando configuración de empresa...');
            const BusinessSettingModelV3 = this.v3Connection.model('BusinessSetting');
            const CompanyConfigModelV4 = this.v4Connection.model('CompanyConfig');

            const setting = await BusinessSettingModelV3.findOne({ business: this.companyId });

            if (!setting) {
                logger.warning('No se encontró configuración en V3, creando configuración por defecto');

                // Crear configuración por defecto si no existe en V3
                const defaultConfig = {
                    _id: new mongoose.Types.ObjectId(),
                    company: this.companyId,
                    pos: new mongoose.Types.ObjectId('679b9e11ddc9c880afc015be'), // RETAIL_1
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

            const transformed = companyConfigMapper.transform(setting.toObject(), defaultPosId);
            const validation = companyConfigMapper.validate(transformed);

            if (validation.valid) {
                await CompanyConfigModelV4.create(transformed);
                logger.success('Configuración de empresa migrada');
            } else {
                logger.error(`Configuración omitida: ${validation.errors.join(', ')}`);
            }

            this.migratedCollections.push({ v3Name: 'BusinessSetting', v4Name: 'CompanyConfig' });
        } catch (error) {
            logger.error('Error al migrar configuración', error);
        }
    }

    async migrateBanks() {
        try {
            logger.info('Migrando bancos...');
            const BanksModelV3 = this.v3Connection.model('Banks');
            const BankModelV4 = this.v4Connection.model('Bank');
            const UsersModelV4 = this.v4Connection.model('Users');

            const banks = await BanksModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${banks.length} bancos`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId });

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de bancos');
                logger.warning('Los bancos se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const bank of banks) {
                const transformed = bankMapper.transform(bank.toObject(), firstUser);
                const validation = bankMapper.validate(transformed);

                if (validation.valid) {
                    await BankModelV4.create(transformed);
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

    async migratePockets() {
        try {
            logger.info('Migrando bolsillos/cajas...');
            const PocketModelV4 = this.v4Connection.model('Pocket');
            let migrated = 0;

            // Solo migrar DynamicBoxes (ignorar MasterBox)
            try {
                const DynamicBoxesModelV3 = this.v3Connection.model('DynamicBoxes');
                const dynamicBoxes = await DynamicBoxesModelV3.find({ business: this.companyId });
                logger.info(`Encontradas ${dynamicBoxes.length} cajas dinámicas`);

                for (const box of dynamicBoxes) {
                    const transformed = pocketMapper.transform(box.toObject());
                    const validation = pocketMapper.validate(transformed);

                    if (validation.valid) {
                        await PocketModelV4.create(transformed);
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

    async migrateCategories() {
        try {
            logger.info('Migrando categorías...');
            const CategoriesModelV3 = this.v3Connection.model('Categories');
            const CategoryModelV4 = this.v4Connection.model('Category');
            const UsersModelV4 = this.v4Connection.model('Users');

            const categories = await CategoriesModelV3.find({ business: this.companyId });
            logger.info(`Encontradas ${categories.length} categorías`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId });

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de categorías');
                logger.warning('Las categorías se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const category of categories) {
                const transformed = categoryMapper.transform(category.toObject(), firstUser);
                const validation = categoryMapper.validate(transformed);

                if (validation.valid) {
                    await CategoryModelV4.create(transformed);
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

    async migratePackaging() {
        try {
            logger.info('Migrando empaques...');
            const PackagingModelV3 = this.v3Connection.model('Packaging');
            const PackagingModelV4 = this.v4Connection.model('Packaging');

            const packagings = await PackagingModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${packagings.length} empaques`);

            let migrated = 0;
            for (const packaging of packagings) {
                const transformed = packagingMapper.transform(packaging.toObject());
                const validation = packagingMapper.validate(transformed);

                if (validation.valid) {
                    await PackagingModelV4.create(transformed);
                    idMapper.set('Packaging', packaging._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Empaque ${packaging._id} (${packaging.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${packagings.length} empaques migrados`);
            this.migratedCollections.push({ v3Name: 'Packaging', v4Name: 'Packaging' });
        } catch (error) {
            logger.error('Error al migrar empaques', error);
        }
    }

    async migrateHauliers() {
        try {
            logger.info('Migrando transportistas...');
            const HauliersModelV3 = this.v3Connection.model('Hauliers');
            const HauliersModelV4 = this.v4Connection.model('Hauliers');

            const hauliers = await HauliersModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${hauliers.length} transportistas`);

            let migrated = 0;
            for (const haulier of hauliers) {
                const transformed = haulierMapper.transform(haulier.toObject());
                const validation = haulierMapper.validate(transformed);

                if (validation.valid) {
                    await HauliersModelV4.create(transformed);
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

    async migrateProviders() {
        try {
            logger.info('Migrando proveedores...');
            const ProviderModelV3 = this.v3Connection.model('Provider');
            const ProviderModelV4 = this.v4Connection.model('Provider');
            const UsersModelV4 = this.v4Connection.model('Users');

            const providers = await ProviderModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${providers.length} proveedores`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId });

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de proveedores');
                logger.warning('Los proveedores se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const provider of providers) {
                const transformed = providerMapper.transform(provider.toObject(), firstUser);
                const validation = providerMapper.validate(transformed);

                if (validation.valid) {
                    await ProviderModelV4.create(transformed);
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

    async migrateCustomers() {
        try {
            logger.info('Migrando clientes...');
            const CustomersModelV3 = this.v3Connection.model('Customers');
            const CustomerModelV4 = this.v4Connection.model('Customer');

            const customers = await CustomersModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${customers.length} clientes`);

            let migrated = 0;
            for (const customer of customers) {
                const transformed = customerMapper.transform(customer.toObject());
                const validation = customerMapper.validate(transformed);

                if (validation.valid) {
                    await CustomerModelV4.create(transformed);
                    idMapper.set('Customer', customer._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Cliente ${customer._id} (${customer.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${customers.length} clientes migrados`);
            this.migratedCollections.push({ v3Name: 'Customers', v4Name: 'Customer' });
        } catch (error) {
            logger.error('Error al migrar clientes', error);
        }
    }

    async migrateProducts() {
        try {
            logger.info('Migrando productos...');
            const ProductModelV3 = this.v3Connection.model('Product');
            const ProductModelV4 = this.v4Connection.model('Product');

            const products = await ProductModelV3.find({ business: this.companyId }); // V3: business
            logger.info(`Encontrados ${products.length} productos`);

            let migrated = 0;
            for (let i = 0; i < products.length; i++) {
                const product = products[i];
                const transformed = productMapper.transform(product.toObject());
                const validation = productMapper.validate(transformed);

                if (validation.valid) {
                    await ProductModelV4.create(transformed);
                    idMapper.set('Product', product._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Producto ${product._id} (${product.name}) omitido: ${validation.errors.join(', ')}`);
                }

                // Mostrar progreso cada 50 productos
                if ((i + 1) % 50 === 0) {
                    logger.progress(i + 1, products.length, 'Productos');
                }
            }

            logger.success(`${migrated}/${products.length} productos migrados`);
            this.migratedCollections.push({ v3Name: 'Product', v4Name: 'Product' });
        } catch (error) {
            logger.error('Error al migrar productos', error);
        }
    }

    async migratePurchases() {
        try {
            logger.info('Migrando compras...');
            const PurchasesModelV3 = this.v3Connection.model('Purchases');
            const HistoryPurchasedProductsModelV3 = this.v3Connection.model('HistoryPurchasedProducts');
            const PurchaseModelV4 = this.v4Connection.model('Purchase');
            const PurchaseLineModelV4 = this.v4Connection.model('PurchaseLine');

            const purchases = await PurchasesModelV3.find({ business: this.companyId });
            logger.info(`Encontradas ${purchases.length} compras`);

            let migrated = 0;
            let linesCreated = 0;

            for (const purchase of purchases) {
                // Obtener los items de esta compra
                const items = await HistoryPurchasedProductsModelV3.find({
                    purchaseId: purchase._id
                });

                // Transformar la compra
                const transformedPurchase = purchaseMapper.transformPurchase(
                    purchase.toObject(),
                    items.map(i => i.toObject())
                );
                const validationPurchase = purchaseMapper.validatePurchase(transformedPurchase);

                if (!validationPurchase.valid) {
                    logger.warning(`Compra ${purchase._id} omitida: ${validationPurchase.errors.join(', ')}`);
                    continue;
                }

                // Transformar las líneas de compra
                const transformedLines = purchaseMapper.transformPurchaseLines(
                    purchase.toObject(),
                    items.map(i => i.toObject())
                );
                const validationLines = purchaseMapper.validatePurchaseLines(transformedLines);

                if (!validationLines.valid) {
                    logger.warning(`Compra ${purchase._id} omitida (líneas inválidas): ${validationLines.errors.join(', ')}`);
                    continue;
                }

                // Crear las líneas de compra primero
                const createdLineIds = [];
                for (const line of transformedLines) {
                    try {
                        const createdLine = await PurchaseLineModelV4.create(line);
                        createdLineIds.push(createdLine._id);
                        linesCreated++;
                    } catch (error) {
                        logger.warning(`Error al crear línea de compra: ${error.message}`);
                    }
                }

                // Agregar las referencias de las líneas a la compra
                transformedPurchase.purchase_lines = createdLineIds;

                // Crear la compra
                try {
                    await PurchaseModelV4.create(transformedPurchase);
                    idMapper.set('Purchase', purchase._id.toString(), transformedPurchase._id);
                    migrated++;
                } catch (error) {
                    logger.warning(`Error al crear compra ${purchase._id}: ${error.message}`);
                    // Si falla la compra, eliminar las líneas creadas
                    if (createdLineIds.length > 0) {
                        await PurchaseLineModelV4.deleteMany({ _id: { $in: createdLineIds } });
                        linesCreated -= createdLineIds.length;
                    }
                }
            }

            logger.success(`${migrated}/${purchases.length} compras migradas`);
            logger.success(`${linesCreated} líneas de compra creadas`);
            this.migratedCollections.push({
                v3Name: 'Purchases + HistoryPurchasedProducts',
                v4Name: 'Purchase + PurchaseLine'
            });
        } catch (error) {
            logger.error('Error al migrar compras', error);
        }
    }

    async migratePurchasePayments() {
        try {
            logger.info('Migrando pagos de compras...');
            const PurchasePaymentHistoryModelV3 = this.v3Connection.model('PurchasePaymentHistory');
            const PurchasePaymentsModelV4 = this.v4Connection.model('PurchasePayments');
            const TypePaymentsModeModelV4 = this.v4Connection.model('TypePaymentsMode');

            const payments = await PurchasePaymentHistoryModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${payments.length} pagos de compras`);

            // Obtener método de pago por defecto (Efectivo)
            let defaultPaymentMethod = await TypePaymentsModeModelV4.findOne({ name: 'Efectivo' });

            if (!defaultPaymentMethod) {
                logger.warning('No se encontró método de pago "Efectivo", usando el primero disponible');
                defaultPaymentMethod = await TypePaymentsModeModelV4.findOne();
            }

            if (!defaultPaymentMethod) {
                logger.error('No se encontró ningún método de pago en V4');
                return;
            }

            let migrated = 0;
            for (const payment of payments) {
                const transformed = purchasePaymentMapper.transform(payment.toObject(), defaultPaymentMethod);
                const validation = purchasePaymentMapper.validate(transformed);

                if (validation.valid) {
                    await PurchasePaymentsModelV4.create(transformed);
                    idMapper.set('PurchasePayment', payment._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Pago ${payment._id} omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${payments.length} pagos de compras migrados`);
            this.migratedCollections.push({ v3Name: 'PurchasePaymentHistory', v4Name: 'PurchasePayments' });
        } catch (error) {
            logger.error('Error al migrar pagos de compras', error);
        }
    }

    async migrateInvoices() {
        try {
            logger.info('Migrando ventas...');
            const SaleModelV3 = this.v3Connection.model('Sale');
            const ProductSalesHistoryModelV3 = this.v3Connection.model('ProductSalesHistory');
            const InvoicesModelV4 = this.v4Connection.model('Invoices');
            const InvoiceLinesModelV4 = this.v4Connection.model('InvoiceLines');

            const sales = await SaleModelV3.find({ business: this.companyId });
            logger.info(`Encontradas ${sales.length} ventas`);

            let migrated = 0;
            for (let i = 0; i < sales.length; i++) {
                const sale = sales[i];

                // Obtener los items de ProductSalesHistory para esta venta
                const productSalesHistory = await ProductSalesHistoryModelV3.find({
                    saleId: sale._id,
                    business: this.companyId
                });

                // Transformar factura
                const transformedInvoice = invoiceMapper.transformInvoice(sale.toObject());
                const invoiceValidation = invoiceMapper.validateInvoice(transformedInvoice);

                if (!invoiceValidation.valid) {
                    logger.warning(`Venta ${sale._id} omitida: ${invoiceValidation.errors.join(', ')}`);
                    continue;
                }

                // Transformar líneas
                const transformedLines = invoiceMapper.transformInvoiceLines(
                    sale.toObject(),
                    productSalesHistory.map(p => p.toObject())
                );
                const linesValidation = invoiceMapper.validateInvoiceLines(transformedLines);

                if (!linesValidation.valid) {
                    logger.warning(`Líneas de venta ${sale._id} omitidas: ${linesValidation.errors.join(', ')}`);
                    continue;
                }

                // Insertar factura y líneas
                await InvoicesModelV4.create(transformedInvoice);
                if (transformedLines.length > 0) {
                    await InvoiceLinesModelV4.insertMany(transformedLines);
                }

                migrated++;

                if ((i + 1) % 50 === 0) {
                    logger.progress(i + 1, sales.length, 'Ventas');
                }
            }

            logger.success(`${migrated}/${sales.length} ventas migradas`);
            this.migratedCollections.push({ v3Name: 'Sale', v4Name: 'Invoices' });

        } catch (error) {
            logger.error('Error al migrar ventas', error);
        }
    }

    async migrateDailyCashClose() {
        try {
            logger.info('Migrando cierres diarios...');
            const ClosingOfTheDayModelV3 = this.v3Connection.model('ClosingOfTheDay');
            const DailyCashCloseModelV4 = this.v4Connection.model('DailyCashClose');
            const closes = await ClosingOfTheDayModelV3.find({ company: this.companyId });

            let migrated = 0;
            for (const close of closes) {
                const transformed = dailyCashCloseMapper.transform(close.toObject());
                if (dailyCashCloseMapper.validate(transformed).valid) {
                    await DailyCashCloseModelV4.create(transformed);
                    migrated++;
                }
            }

            logger.success(`${migrated}/${closes.length} cierres diarios migrados`);
            this.migratedCollections.push({ v3Name: 'ClosingOfTheDay', v4Name: 'DailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres diarios', error);
        }
    }

    async migrateTotalDailyCashClose() {
        try {
            logger.info('Migrando cierres totales...');
            const FinancialClosureModelV3 = this.v3Connection.model('FinancialClosure');
            const TotalDailyCashCloseModelV4 = this.v4Connection.model('TotalDailyCashClose');
            const closures = await FinancialClosureModelV3.find({ company: this.companyId });

            let migrated = 0;
            for (const closure of closures) {
                const transformed = totalDailyCashCloseMapper.transform(closure.toObject());
                if (totalDailyCashCloseMapper.validate(transformed).valid) {
                    await TotalDailyCashCloseModelV4.create(transformed);
                    migrated++;
                }
            }

            logger.success(`${migrated}/${closures.length} cierres totales migrados`);
            this.migratedCollections.push({ v3Name: 'FinancialClosure', v4Name: 'TotalDailyCashClose' });
        } catch (error) {
            logger.error('Error al migrar cierres totales', error);
        }
    }

    async migrateVariableExpenses() {
        try {
            logger.info('Migrando gastos variables...');
            const VariableExpendsModelV3 = this.v3Connection.model('VariableExpends');
            const VariableExpenseModelV4 = this.v4Connection.model('VariableExpense');

            const expenses = await VariableExpendsModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${expenses.length} gastos variables`);

            let migrated = 0;
            for (const expense of expenses) {
                const transformed = variableExpenseMapper.transform(expense.toObject());
                const validation = variableExpenseMapper.validate(transformed);

                if (validation.valid) {
                    await VariableExpenseModelV4.create(transformed);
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

    async migrateRoles() {
        try {
            logger.info('Migrando roles...');
            const RolesModelV3 = this.v3Connection.model('Roles');
            const RolesModelV4 = this.v4Connection.model('Roles');

            const roles = await RolesModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${roles.length} roles`);

            let migrated = 0;
            for (const role of roles) {
                const transformed = roleMapper.transform(role.toObject());
                const validation = roleMapper.validate(transformed);

                if (validation.valid) {
                    await RolesModelV4.create(transformed);
                    idMapper.set('Role', role._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Rol ${role._id} (${role.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${roles.length} roles migrados`);
            this.migratedCollections.push({ v3Name: 'Roles', v4Name: 'Roles' });
        } catch (error) {
            logger.error('Error al migrar roles', error);
        }
    }

    async migrateEmployees() {
        try {
            logger.info('Migrando empleados...');
            const EmployeesModelV3 = this.v3Connection.model('Employees');
            const EmployeesModelV4 = this.v4Connection.model('Employees');

            const employees = await EmployeesModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${employees.length} empleados`);

            let migrated = 0;
            for (const employee of employees) {
                const transformed = employeeMapper.transform(employee.toObject());
                const validation = employeeMapper.validate(transformed);

                if (validation.valid) {
                    await EmployeesModelV4.create(transformed);
                    idMapper.set('Employees', employee._id.toString(), transformed._id);
                    migrated++;
                } else {
                    logger.warning(`Empleado ${employee._id} (${employee.name}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${employees.length} empleados migrados`);
            this.migratedCollections.push({ v3Name: 'Employees', v4Name: 'Employees' });
        } catch (error) {
            logger.error('Error al migrar empleados', error);
        }
    }

    async migrateUsers() {
        try {
            logger.info('Migrando usuarios...');
            const UsersModelV3 = this.v3Connection.model('User'); // Modelo V3 es 'User'
            const UsersModelV4 = this.v4Connection.model('Users');

            // V3 no tiene campo business/company, obtener todos los usuarios
            const users = await UsersModelV3.find({});
            logger.info(`Encontrados ${users.length} usuarios totales`);

            let migrated = 0;
            for (const user of users) {
                // Asignar la empresa actual a todos los usuarios
                // En V3 los usuarios no tienen empresa, en V4 sí
                const transformed = userMapper.transform(user.toObject(), this.companyId);
                const validation = userMapper.validate(transformed);

                if (validation.valid) {
                    try {
                        await UsersModelV4.create(transformed);
                        idMapper.set('User', user._id.toString(), transformed._id);
                        migrated++;
                    } catch (error) {
                        // Si el usuario ya existe (email duplicado), intentar actualizar
                        if (error.code === 11000) {
                            logger.warning(`Usuario ${user.email} ya existe, omitiendo...`);
                        } else {
                            logger.warning(`Error al crear usuario ${user.email}: ${error.message}`);
                        }
                    }
                } else {
                    logger.warning(`Usuario ${user._id} (${user.email}) omitido: ${validation.errors.join(', ')}`);
                }
            }

            logger.success(`${migrated}/${users.length} usuarios migrados`);
            this.migratedCollections.push({ v3Name: 'User', v4Name: 'Users' });
        } catch (error) {
            logger.error('Error al migrar usuarios', error);
        }
    }
    async migrateDailyCashCloses() {
        try {
            logger.info('Migrando cierres de caja diarios...');
            const ClosingOfTheDayModelV3 = this.v3Connection.model('ClosingOfTheDay');
            const DailyCashCloseModelV4 = this.v4Connection.model('DailyCashClose');

            const closes = await ClosingOfTheDayModelV3.find({ BusinessID: this.companyId });
            logger.info(`Encontrados ${closes.length} cierres de caja`);

            let migrated = 0;
            for (const close of closes) {
                const transformed = dailyCashCloseMapper.transform(close.toObject());
                const validation = dailyCashCloseMapper.validate(transformed);

                if (validation.valid) {
                    await DailyCashCloseModelV4.create(transformed);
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
        async migrateTotalDailyCashCloses() {
        try {
            logger.info('Migrando cierres financieros totales...');
            const FinancialClosureModelV3 = this.v3Connection.model('FinancialClosure');
            const TotalDailyCashCloseModelV4 = this.v4Connection.model('TotalDailyCashClose');
            const UsersModelV4 = this.v4Connection.model('Users');

            const closures = await FinancialClosureModelV3.find({ business: this.companyId });
            logger.info(`Encontrados ${closures.length} cierres financieros`);

            // Obtener el primer usuario de la empresa para usar como created_by
            const firstUser = await UsersModelV4.findOne({ company: this.companyId });

            if (!firstUser) {
                logger.warning('No se encontró ningún usuario en V4 para asignar como creador de cierres');
                logger.warning('Los cierres se migrarán sin usuario creador');
            }

            let migrated = 0;
            for (const closure of closures) {
                const transformed = totalDailyCashCloseMapper.transform(closure.toObject(), firstUser);
                const validation = totalDailyCashCloseMapper.validate(transformed);

                if (validation.valid) {
                    await TotalDailyCashCloseModelV4.create(transformed);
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
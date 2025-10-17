const logger = require('../utils/logger');

/**
 * Validaciones antes de iniciar la migración
 */

class PreMigrationValidator {
    /**
     * Valida que el company_id existe en V3
     */
    async validateCompanyExistsInV3(v3Connection, companyId) {
        try {
            const BusinessModel = v3Connection.model('Business');
            const business = await BusinessModel.findById(companyId);
            
            if (!business) {
                logger.error(`Company ID ${companyId} no existe en V3`);
                return false;
            }
            
            logger.success(`Company encontrada en V3: ${business.business_name}`);
            return true;
        } catch (error) {
            logger.error('Error al validar company en V3', error);
            return false;
        }
    }

    /**
     * Valida que el company_id NO existe en V4 (evitar duplicados)
     */
    async validateCompanyNotExistsInV4(v4Connection, companyId) {
        try {
            const CompanyModel = v4Connection.model('Company');
            const company = await CompanyModel.findById(companyId);
            
            if (company) {
                logger.error(`Company ID ${companyId} ya existe en V4. No se puede duplicar.`);
                return false;
            }
            
            logger.success('Company no existe en V4. Puede proceder con la migración.');
            return true;
        } catch (error) {
            logger.error('Error al validar company en V4', error);
            return false;
        }
    }

    /**
     * Valida la integridad de datos en V3
     */
    async validateDataIntegrity(v3Connection, companyId) {
        try {
            logger.info('Validando integridad de datos en V3...');
            
            const checks = [];
            
            // Verificar productos sin categoría
            const ProductModel = v3Connection.model('Product');
            const productsWithoutCategory = await ProductModel.countDocuments({
                business: companyId, // V3 usa 'business'
                category: { $exists: false }
            });
            
            if (productsWithoutCategory > 0) {
                logger.warning(`${productsWithoutCategory} productos sin categoría`);
                checks.push({ type: 'warning', message: `${productsWithoutCategory} productos sin categoría` });
            }
            
            // Verificar que existen usuarios (necesarios para created_by en V4)
            const UserModel = v3Connection.model('User');
            const usersCount = await UserModel.countDocuments({});
            
            if (usersCount === 0) {
                logger.error('No hay usuarios en V3. Se necesita al menos un usuario para la migración.');
                checks.push({ type: 'error', message: 'No hay usuarios en V3' });
                return { valid: false, checks };
            } else {
                logger.success(`${usersCount} usuarios encontrados en V3`);
                checks.push({ type: 'success', message: `${usersCount} usuarios encontrados` });
            }
            
            // Verificar compras sin items
            const PurchaseModel = v3Connection.model('Purchases');
            const HistoryPurchasedProductsModel = v3Connection.model('HistoryPurchasedProducts');
            
            const purchases = await PurchaseModel.find({ business: companyId }).select('_id');
            let purchasesWithoutItems = 0;
            
            for (const purchase of purchases) {
                const itemsCount = await HistoryPurchasedProductsModel.countDocuments({
                    purchaseId: purchase._id
                });
                if (itemsCount === 0) {
                    purchasesWithoutItems++;
                }
            }
            
            if (purchasesWithoutItems > 0) {
                logger.warning(`${purchasesWithoutItems} compras sin items`);
                checks.push({ type: 'warning', message: `${purchasesWithoutItems} compras sin items` });
            }
            
            // Verificar proveedores sin nombre
            const ProviderModel = v3Connection.model('Provider');
            const providersWithoutName = await ProviderModel.countDocuments({
                business: companyId,
                name: { $exists: false }
            });
            
            if (providersWithoutName > 0) {
                logger.warning(`${providersWithoutName} proveedores sin nombre`);
                checks.push({ type: 'warning', message: `${providersWithoutName} proveedores sin nombre` });
            }
            
            // Verificar clientes sin nombre
            const CustomerModel = v3Connection.model('Customer');
            const customersWithoutName = await CustomerModel.countDocuments({
                business: companyId,
                name: { $exists: false }
            });
            
            if (customersWithoutName > 0) {
                logger.warning(`${customersWithoutName} clientes sin nombre`);
                checks.push({ type: 'warning', message: `${customersWithoutName} clientes sin nombre` });
            }
            
            // Resumen de datos a migrar
            const productsCount = await ProductModel.countDocuments({ business: companyId });
            const customersCount = await CustomerModel.countDocuments({ business: companyId });
            const providersCount = await ProviderModel.countDocuments({ business: companyId });
            const purchasesCount = await PurchaseModel.countDocuments({ business: companyId });
            
            logger.info('='.repeat(60));
            logger.info('RESUMEN DE DATOS A MIGRAR:');
            logger.info(`  - Productos: ${productsCount}`);
            logger.info(`  - Clientes: ${customersCount}`);
            logger.info(`  - Proveedores: ${providersCount}`);
            logger.info(`  - Compras: ${purchasesCount}`);
            logger.info(`  - Usuarios: ${usersCount}`);
            logger.info('='.repeat(60));
            
            logger.success('Validación de integridad completada');
            return { valid: true, checks };
        } catch (error) {
            logger.error('Error al validar integridad de datos', error);
            return { valid: false, checks: [] };
        }
    }

    /**
     * Valida conexiones a ambas bases de datos
     */
    async validateConnections(v3Connection, v4Connection) {
        try {
            logger.info('Validando conexiones a bases de datos...');
            
            // Verificar V3
            if (!v3Connection || v3Connection.readyState !== 1) {
                logger.error('Conexión a V3 no está activa');
                return false;
            }
            
            // Verificar V4
            if (!v4Connection || v4Connection.readyState !== 1) {
                logger.error('Conexión a V4 no está activa');
                return false;
            }
            
            logger.success('Ambas conexiones están activas');
            return true;
        } catch (error) {
            logger.error('Error al validar conexiones', error);
            return false;
        }
    }

    /**
     * Valida que existen los modelos necesarios
     */
    async validateModelsExist(v3Connection, v4Connection) {
        try {
            logger.info('Validando modelos de Mongoose...');
            
            const v3Models = [
                'Business', 'Product', 'Customer', 'Provider', 'Purchases', 
                'HistoryPurchasedProducts', 'User', 'Roles', 'VariableExpends',
                'ClosingOfTheDay', 'FinancialClosure', 'PurchasePaymentHistory'
            ];
            
            const v4Models = [
                'Company', 'Product', 'Customer', 'Provider', 'Purchase',
                'PurchaseLine', 'Users', 'Roles', 'VariableExpense',
                'DailyCashClose', 'TotalDailyCashClose', 'PurchasePayments'
            ];
            
            // Verificar V3
            for (const modelName of v3Models) {
                try {
                    v3Connection.model(modelName);
                } catch (error) {
                    logger.error(`Modelo V3 '${modelName}' no encontrado`);
                    return false;
                }
            }
            
            // Verificar V4
            for (const modelName of v4Models) {
                try {
                    v4Connection.model(modelName);
                } catch (error) {
                    logger.error(`Modelo V4 '${modelName}' no encontrado`);
                    return false;
                }
            }
            
            logger.success('Todos los modelos necesarios están disponibles');
            return true;
        } catch (error) {
            logger.error('Error al validar modelos', error);
            return false;
        }
    }

    /**
     * Ejecuta todas las validaciones pre-migración
     */
    async validateAll(v3Connection, v4Connection, companyId) {
        logger.info('='.repeat(80));
        logger.info('INICIANDO VALIDACIONES PRE-MIGRACIÓN');
        logger.info('='.repeat(80));
        
        const results = {
            connections: false,
            modelsExist: false,
            companyExistsV3: false,
            companyNotExistsV4: false,
            dataIntegrity: { valid: false, checks: [] }
        };
        
        // 1. Validar conexiones
        results.connections = await this.validateConnections(v3Connection, v4Connection);
        if (!results.connections) {
            logger.error('Validación de conexiones falló. Abortando migración.');
            return { valid: false, results };
        }
        
        // 2. Validar modelos existen
        results.modelsExist = await this.validateModelsExist(v3Connection, v4Connection);
        if (!results.modelsExist) {
            logger.error('Validación de modelos falló. Abortando migración.');
            return { valid: false, results };
        }
        
        // 3. Validar company existe en V3
        results.companyExistsV3 = await this.validateCompanyExistsInV3(v3Connection, companyId);
        if (!results.companyExistsV3) {
            logger.error('Company no existe en V3. Abortando migración.');
            return { valid: false, results };
        }
        
        // 4. Validar company NO existe en V4
        results.companyNotExistsV4 = await this.validateCompanyNotExistsInV4(v4Connection, companyId);
        if (!results.companyNotExistsV4) {
            logger.error('Company ya existe en V4. Abortando migración.');
            return { valid: false, results };
        }
        
        // 5. Validar integridad de datos
        results.dataIntegrity = await this.validateDataIntegrity(v3Connection, companyId);
        if (!results.dataIntegrity.valid) {
            logger.error('Validación de integridad falló. Abortando migración.');
            return { valid: false, results };
        }
        
        logger.info('='.repeat(80));
        logger.success('TODAS LAS VALIDACIONES PRE-MIGRACIÓN COMPLETADAS');
        logger.info('='.repeat(80));
        
        return { valid: true, results };
    }
}

module.exports = new PreMigrationValidator();
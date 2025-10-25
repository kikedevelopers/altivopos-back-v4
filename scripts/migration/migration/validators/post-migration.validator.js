const logger = require('../utils/logger');

/**
 * Validaciones después de completar la migración
 */

class PostMigrationValidator {
    /**
     * Verifica conteo de documentos migrados
     */
    async validateDocumentCounts(v3Connection, v4Connection, companyId, collections) {
        logger.info('Validando conteo de documentos...');
        
        const { ObjectId } = require('mongodb');
        const results = {};
        
        // Mapeo de nombres de colecciones V3 a nombres de colecciones en MongoDB
        const v3CollectionMap = {
            'Business': 'businesses',
            'BusinessSetting': 'BusinessSetting',
            'User': 'users',
            'Roles': 'roles',
            'Employees': 'employees',
            'Category': 'categories',
            'Packaging': 'packaging',
            'Hauliers': 'hauliers',
            'Provider': 'providers',
            'Customer': 'customers',
            'Product': 'products',
            'Purchases': 'purchases',
            'HistoryPurchasedProducts': 'historyPurchasedProducts',
            'PurchasePaymentHistory': 'purchasePaymentHistory',
            'Sale': 'sales',
            'SalesCreditHistory': 'salesCreditHistory',
            'Banks': 'banks',
            'DynamicBoxes': 'dynamicBoxes',
            'VariableExpends': 'variableExpends',
            'ClosingOfTheDay': 'closingOfTheDay',
            'FinancialClosure': 'financialClosure'
        };
        
        for (const collection of collections) {
            try {
                // Usar driver nativo para V3 para evitar conflictos de BSON
                const v3CollectionName = v3CollectionMap[collection.v3Name] || collection.v3Name.toLowerCase();
                const v3Collection = v3Connection.db.collection(v3CollectionName);
                const v4Model = v4Connection.model(collection.v4Name);
                
                // V3 usa 'business' o 'BusinessID', V4 usa 'company'
                let v3Query = {};
                let v4Query = { company: companyId };
                
                // Determinar el campo correcto para V3
                if (collection.v3Name === 'ClosingOfTheDay') {
                    v3Query = { BusinessID: new ObjectId(companyId) };
                } else if (collection.v3Name === 'User') {
                    // Users en V3 no tienen campo business/company - skip
                    continue;
                } else {
                    v3Query = { business: new ObjectId(companyId) };
                }
                
                const v3Count = await v3Collection.countDocuments(v3Query);
                const v4Count = await v4Model.countDocuments(v4Query);
                
                results[collection.v4Name] = {
                    v3: v3Count,
                    v4: v4Count,
                    match: v3Count === v4Count
                };
                
                if (v3Count === v4Count) {
                    logger.success(`${collection.v4Name}: ${v4Count} documentos migrados correctamente`);
                } else {
                    logger.warning(`${collection.v4Name}: Discrepancia - V3: ${v3Count}, V4: ${v4Count}`);
                }
            } catch (error) {
                logger.error(`Error al validar ${collection.v4Name}`, error);
                results[collection.v4Name] = { error: error.message };
            }
        }
        
        return results;
    }

    /**
     * Verifica referencias cruzadas
     */
    async validateReferences(v4Connection, companyId) {
        logger.info('Validando referencias cruzadas...');
        
        const issues = [];
        
        try {
            // Verificar productos sin categoría
            const ProductModel = v4Connection.model('Product');
            const productsWithCategory = await ProductModel.find({
                company: companyId,
                'category._id': { $exists: true, $ne: null }
            });
            
            logger.info(`Verificando ${productsWithCategory.length} productos con categoría...`);
            
            // Verificar compras sin proveedor
            const PurchaseModel = v4Connection.model('Purchase');
            const purchasesWithoutProvider = await PurchaseModel.countDocuments({
                company: companyId,
                provider: { $exists: false }
            });
            
            if (purchasesWithoutProvider > 0) {
                issues.push({
                    type: 'Purchase',
                    count: purchasesWithoutProvider,
                    issue: 'Compras sin proveedor'
                });
            }
            
            // Verificar líneas de compra sin producto
            const PurchaseLineModel = v4Connection.model('PurchaseLine');
            const linesWithoutProduct = await PurchaseLineModel.countDocuments({
                company: companyId,
                item_id: { $exists: false }
            });
            
            if (linesWithoutProduct > 0) {
                issues.push({
                    type: 'PurchaseLine',
                    count: linesWithoutProduct,
                    issue: 'Líneas de compra sin producto'
                });
            }
            
            // Verificar usuarios sin empresa
            const UsersModel = v4Connection.model('Users');
            const usersWithoutCompany = await UsersModel.countDocuments({
                company: { $exists: false }
            });
            
            if (usersWithoutCompany > 0) {
                issues.push({
                    type: 'Users',
                    count: usersWithoutCompany,
                    issue: 'Usuarios sin empresa'
                });
            }
            
            if (issues.length === 0) {
                logger.success('Todas las referencias son válidas');
            } else {
                logger.warning(`Se encontraron ${issues.length} tipos de problemas de referencias`);
                issues.forEach(issue => {
                    logger.warning(`  - ${issue.type}: ${issue.count} ${issue.issue}`);
                });
            }
            
        } catch (error) {
            logger.error('Error al validar referencias', error);
        }
        
        return issues;
    }

    /**
     * Verifica totales críticos (ventas, inventario, etc.)
     */
    async validateCriticalTotals(v3Connection, v4Connection, companyId) {
        logger.info('Validando totales críticos...');
        
        const results = {};
        
        try {
            // Total de productos
            const ProductModelV3 = v3Connection.model('Product');
            const ProductModelV4 = v4Connection.model('Product');
            
            const v3ProductsCount = await ProductModelV3.countDocuments({ business: companyId });
            const v4ProductsCount = await ProductModelV4.countDocuments({ company: companyId });
            
            results.products = {
                v3: v3ProductsCount,
                v4: v4ProductsCount,
                match: v3ProductsCount === v4ProductsCount
            };
            
            if (results.products.match) {
                logger.success(`Total de productos coincide: ${v4ProductsCount}`);
            } else {
                logger.warning(`Discrepancia en productos: V3=${v3ProductsCount}, V4=${v4ProductsCount}`);
            }
            
            // Total de clientes
            const CustomerModelV3 = v3Connection.model('Customer');
            const CustomerModelV4 = v4Connection.model('Customer');
            
            const v3CustomersCount = await CustomerModelV3.countDocuments({ business: companyId });
            const v4CustomersCount = await CustomerModelV4.countDocuments({ company: companyId });
            
            results.customers = {
                v3: v3CustomersCount,
                v4: v4CustomersCount,
                match: v3CustomersCount === v4CustomersCount
            };
            
            if (results.customers.match) {
                logger.success(`Total de clientes coincide: ${v4CustomersCount}`);
            } else {
                logger.warning(`Discrepancia en clientes: V3=${v3CustomersCount}, V4=${v4CustomersCount}`);
            }
            
            // Total de compras
            const PurchaseModelV3 = v3Connection.model('Purchases');
            const PurchaseModelV4 = v4Connection.model('Purchase');
            
            const v3PurchasesTotal = await PurchaseModelV3.aggregate([
                { $match: { business: companyId } },
                { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } }
            ]);
            
            const v4PurchasesTotal = await PurchaseModelV4.aggregate([
                { $match: { company: companyId } },
                { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } }
            ]);
            
            const v3Total = v3PurchasesTotal[0]?.total || 0;
            const v4Total = v4PurchasesTotal[0]?.total || 0;
            const v3Count = v3PurchasesTotal[0]?.count || 0;
            const v4Count = v4PurchasesTotal[0]?.count || 0;
            
            results.purchases = {
                v3: { total: v3Total, count: v3Count },
                v4: { total: v4Total, count: v4Count },
                difference: Math.abs(v3Total - v4Total),
                match: Math.abs(v3Total - v4Total) < 0.01 // Tolerancia de 1 centavo
            };
            
            if (results.purchases.match) {
                logger.success(`Total de compras coincide: $${v4Total.toFixed(2)} (${v4Count} compras)`);
            } else {
                logger.warning(`Discrepancia en total de compras: V3=$${v3Total.toFixed(2)} (${v3Count}), V4=$${v4Total.toFixed(2)} (${v4Count})`);
            }
            
        } catch (error) {
            logger.error('Error al validar totales críticos', error);
        }
        
        return results;
    }

    /**
     * Ejecuta todas las validaciones post-migración
     */
    async validateAll(v3Connection, v4Connection, companyId, migratedCollections) {
        logger.info('='.repeat(80));
        logger.info('INICIANDO VALIDACIONES POST-MIGRACIÓN');
        logger.info('='.repeat(80));
        
        const results = {
            documentCounts: {},
            references: [],
            criticalTotals: {}
        };
        
        // 1. Validar conteo de documentos
        results.documentCounts = await this.validateDocumentCounts(
            v3Connection, 
            v4Connection, 
            companyId, 
            migratedCollections
        );
        
        // 2. Validar referencias
        results.references = await this.validateReferences(v4Connection, companyId);
        
        // 3. Validar totales críticos
        results.criticalTotals = await this.validateCriticalTotals(
            v3Connection, 
            v4Connection, 
            companyId
        );
        
        logger.info('='.repeat(80));
        logger.success('VALIDACIONES POST-MIGRACIÓN COMPLETADAS');
        logger.info('='.repeat(80));
        
        return results;
    }
}

module.exports = new PostMigrationValidator();
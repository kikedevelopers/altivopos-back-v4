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
        
        const results = {};
        
        for (const collection of collections) {
            try {
                const v3Model = v3Connection.model(collection.v3Name);
                const v4Model = v4Connection.model(collection.v4Name);
                
                const v3Count = await v3Model.countDocuments({ company: companyId });
                const v4Count = await v4Model.countDocuments({ company: companyId });
                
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
            const productsWithInvalidCategory = await ProductModel.find({
                company: companyId,
                category: { $exists: true }
            }).populate('category');
            
            for (const product of productsWithInvalidCategory) {
                if (!product.category) {
                    issues.push({
                        type: 'Product',
                        id: product._id,
                        issue: 'Categoría referenciada no existe'
                    });
                }
            }
            
            // Verificar facturas sin cliente
            const InvoiceModel = v4Connection.model('Invoices');
            const invoicesWithInvalidCustomer = await InvoiceModel.find({
                company: companyId,
                customer: { $exists: true }
            }).populate('customer');
            
            for (const invoice of invoicesWithInvalidCustomer) {
                if (!invoice.customer) {
                    issues.push({
                        type: 'Invoice',
                        id: invoice._id,
                        issue: 'Cliente referenciado no existe'
                    });
                }
            }
            
            if (issues.length === 0) {
                logger.success('Todas las referencias son válidas');
            } else {
                logger.warning(`Se encontraron ${issues.length} problemas de referencias`);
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
            // Total de ventas
            const SaleModelV3 = v3Connection.model('Sale');
            const InvoiceModelV4 = v4Connection.model('Invoices');
            
            const v3SalesTotal = await SaleModelV3.aggregate([
                { $match: { company: companyId } },
                { $group: { _id: null, total: { $sum: '$total' } } }
            ]);
            
            const v4InvoicesTotal = await InvoiceModelV4.aggregate([
                { $match: { company: companyId } },
                { $group: { _id: null, total: { $sum: '$total' } } }
            ]);
            
            const v3Total = v3SalesTotal[0]?.total || 0;
            const v4Total = v4InvoicesTotal[0]?.total || 0;
            
            results.sales = {
                v3: v3Total,
                v4: v4Total,
                difference: Math.abs(v3Total - v4Total),
                match: Math.abs(v3Total - v4Total) < 0.01 // Tolerancia de 1 centavo
            };
            
            if (results.sales.match) {
                logger.success(`Total de ventas coincide: $${v4Total.toFixed(2)}`);
            } else {
                logger.warning(`Discrepancia en total de ventas: V3=$${v3Total.toFixed(2)}, V4=$${v4Total.toFixed(2)}`);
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
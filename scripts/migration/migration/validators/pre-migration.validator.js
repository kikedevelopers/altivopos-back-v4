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
                company: companyId,
                category: { $exists: false }
            });
            
            if (productsWithoutCategory > 0) {
                logger.warning(`${productsWithoutCategory} productos sin categoría`);
                checks.push({ type: 'warning', message: `${productsWithoutCategory} productos sin categoría` });
            }
            
            // Verificar ventas sin cliente
            const SaleModel = v3Connection.model('Sale');
            const salesWithoutCustomer = await SaleModel.countDocuments({
                company: companyId,
                customer: { $exists: false }
            });
            
            if (salesWithoutCustomer > 0) {
                logger.warning(`${salesWithoutCustomer} ventas sin cliente`);
                checks.push({ type: 'warning', message: `${salesWithoutCustomer} ventas sin cliente` });
            }
            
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
     * Ejecuta todas las validaciones pre-migración
     */
    async validateAll(v3Connection, v4Connection, companyId) {
        logger.info('='.repeat(80));
        logger.info('INICIANDO VALIDACIONES PRE-MIGRACIÓN');
        logger.info('='.repeat(80));
        
        const results = {
            connections: false,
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
        
        // 2. Validar company existe en V3
        results.companyExistsV3 = await this.validateCompanyExistsInV3(v3Connection, companyId);
        if (!results.companyExistsV3) {
            logger.error('Company no existe en V3. Abortando migración.');
            return { valid: false, results };
        }
        
        // 3. Validar company NO existe en V4
        results.companyNotExistsV4 = await this.validateCompanyNotExistsInV4(v4Connection, companyId);
        if (!results.companyNotExistsV4) {
            logger.error('Company ya existe en V4. Abortando migración.');
            return { valid: false, results };
        }
        
        // 4. Validar integridad de datos
        results.dataIntegrity = await this.validateDataIntegrity(v3Connection, companyId);
        
        logger.info('='.repeat(80));
        logger.success('TODAS LAS VALIDACIONES PRE-MIGRACIÓN COMPLETADAS');
        logger.info('='.repeat(80));
        
        return { valid: true, results };
    }
}

module.exports = new PreMigrationValidator();
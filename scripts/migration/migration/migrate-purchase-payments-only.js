const mongoose = require('mongoose');
const logger = require('../utils/logger');
const { cleanV3Document } = require('../utils/clean-v3-document');
const purchasePaymentMapper = require('./mappers/purchase-payment.mapper');
const idMapper = require('./utils/id-mapper');

class PurchasePaymentsMigration {
    constructor(v3Connection, v4Connection, companyId) {
        this.v3Connection = v3Connection;
        this.v4Connection = v4Connection;
        this.companyId = companyId;
    }

    async migratePurchasePaymentsOnly() {
        try {
            logger.info('=== MIGRANDO SOLO PAGOS DE COMPRAS ===');
            const { ObjectId } = require('mongodb');
            
            // Modelos
            const PurchasePaymentHistoryModelV3 = this.v3Connection.db.collection('purchasePaymentHistory');
            const PurchasePaymentsModelV4 = this.v4Connection.model('PurchasePayments');
            const TypePaymentsModeModelV4 = this.v4Connection.model('TypePaymentsMode');
            const UsersModelV4 = this.v4Connection.model('Users');

            // Obtener pagos pendientes (que no existen en V4)
            const allPaymentsV3 = await PurchasePaymentHistoryModelV3.find({ 
                business: new ObjectId(this.companyId) 
            }).toArray();
            
            logger.info(`Encontrados ${allPaymentsV3.length} pagos en V3`);

            // Verificar cuáles ya existen en V4
            const existingPaymentsV4 = await PurchasePaymentsModelV4.find({ 
                company: this.companyId 
            }).select('_id').lean();
            
            const existingIds = new Set(existingPaymentsV4.map(p => p._id.toString()));
            
            // Filtrar solo los pagos que NO existen en V4
            const pendingPayments = allPaymentsV3.filter(payment => 
                !existingIds.has(payment._id.toString())
            );

            logger.info(`${pendingPayments.length} pagos pendientes por migrar`);
            logger.info(`${existingPaymentsV4.length} pagos ya migrados (se omitirán)`);

            if (pendingPayments.length === 0) {
                logger.success('No hay pagos pendientes por migrar');
                return;
            }

            // Obtener método de pago por defecto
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

            // Obtener usuario por defecto
            const defaultUser = await UsersModelV4.findOne({ company: this.companyId });
            if (!defaultUser) {
                logger.warning('No se encontró usuario por defecto para pagos de compras');
            }

            // Reconstruir idMapper para compras (necesario para las referencias)
            await this.rebuildPurchaseIdMapper();

            let migrated = 0;
            let errors = 0;

            for (const payment of pendingPayments) {
                try {
                    const plainPayment = cleanV3Document(payment);
                    const transformed = purchasePaymentMapper.transform(plainPayment, defaultPaymentMethod, defaultUser);
                    const validation = purchasePaymentMapper.validate(transformed);

                    if (validation.valid) {
                        await PurchasePaymentsModelV4.create([transformed]);
                        migrated++;
                        
                        if (migrated % 10 === 0) {
                            logger.progress(migrated, pendingPayments.length, 'Pagos');
                        }
                    } else {
                        logger.warning(`Pago ${payment._id} omitido: ${validation.errors.join(', ')}`);
                        errors++;
                    }
                } catch (error) {
                    logger.error(`Error al migrar pago ${payment._id}: ${error.message}`);
                    errors++;
                }
            }

            logger.success(`=== RESULTADO ===`);
            logger.success(`${migrated}/${pendingPayments.length} pagos migrados exitosamente`);
            if (errors > 0) {
                logger.warning(`${errors} pagos con errores`);
            }

        } catch (error) {
            logger.error('Error en migración de pagos de compras', error);
        }
    }

    async rebuildPurchaseIdMapper() {
        try {
            logger.info('Reconstruyendo mapeo de IDs de compras...');
            const { ObjectId } = require('mongodb');
            
            // Obtener todas las compras de V4 para reconstruir el mapeo
            const PurchaseModelV4 = this.v4Connection.model('Purchase');
            const purchasesV4 = await PurchaseModelV4.find({ 
                company: this.companyId 
            }).select('_id').lean();

            // Asumir que los IDs se conservaron (V3 _id = V4 _id)
            for (const purchase of purchasesV4) {
                idMapper.set('Purchase', purchase._id.toString(), purchase._id);
            }

            logger.info(`${purchasesV4.length} compras mapeadas para referencias`);
        } catch (error) {
            logger.error('Error reconstruyendo mapeo de compras', error);
        }
    }
}

module.exports = PurchasePaymentsMigration;

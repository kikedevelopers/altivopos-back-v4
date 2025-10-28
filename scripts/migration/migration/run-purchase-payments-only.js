const config = require('./config');
const logger = require('./utils/logger');
const { cleanV3Document } = require('./utils/clean-v3-document');
const purchasePaymentMapper = require('./mappers/purchase-payment.mapper');
const idMapper = require('./utils/id-mapper');

/**
 * Script específico para migrar SOLO los pagos de compras pendientes
 * No toca ningún otro dato, solo completa los pagos que faltaron
 */

async function migratePurchasePaymentsOnly() {
    const companyId = "652abe8784352c09f543bb02"; // Tu company ID
    let v3Connection = null;
    let v4Connection = null;
    
    try {
        logger.startLog(companyId);
        logger.info('=== MIGRANDO SOLO PAGOS DE COMPRAS PENDIENTES ===');
        
        // Conectar
        v3Connection = await config.connectV3();
        v4Connection = await config.connectV4();
        
        const { ObjectId } = require('mongodb');
        
        // Modelos
        const PurchasePaymentHistoryModelV3 = v3Connection.db.collection('purchasePaymentHistory');
        const PurchasePaymentsModelV4 = v4Connection.model('PurchasePayments');
        const TypePaymentsModeModelV4 = v4Connection.model('TypePaymentsMode');
        const UsersModelV4 = v4Connection.model('Users');

        // Obtener pagos pendientes (que no existen en V4)
        const allPaymentsV3 = await PurchasePaymentHistoryModelV3.find({ 
            business: new ObjectId(companyId) 
        }).toArray();
        
        logger.info(`Encontrados ${allPaymentsV3.length} pagos en V3`);

        // Verificar cuáles ya existen en V4
        const existingPaymentsV4 = await PurchasePaymentsModelV4.find({ 
            company: companyId 
        }).select('_id').lean();
        
        const existingIds = new Set(existingPaymentsV4.map(p => p._id.toString()));
        
        // Filtrar solo los pagos que NO existen en V4
        const pendingPayments = allPaymentsV3.filter(payment => 
            !existingIds.has(payment._id.toString())
        );

        logger.info(`${pendingPayments.length} pagos pendientes por migrar`);
        logger.info(`${existingPaymentsV4.length} pagos ya migrados (se omitirán)`);

        if (pendingPayments.length === 0) {
            logger.success('✅ No hay pagos pendientes por migrar');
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
            logger.error('❌ No se encontró ningún método de pago en V4');
            return;
        }

        // Obtener usuario por defecto
        const defaultUser = await UsersModelV4.findOne({ company: companyId });
        if (!defaultUser) {
            logger.warning('No se encontró usuario por defecto para pagos de compras');
        }

        // Reconstruir idMapper para compras (necesario para las referencias)
        await rebuildPurchaseIdMapper(v4Connection, companyId);

        let migrated = 0;
        let errors = 0;
        const PurchaseModelV4 = v4Connection.model('Purchase');

        logger.info('Iniciando migración de pagos pendientes...');
        
        for (const payment of pendingPayments) {
            try {
                const plainPayment = cleanV3Document(payment);
                const transformed = purchasePaymentMapper.transform(plainPayment, defaultPaymentMethod, defaultUser);
                const validation = purchasePaymentMapper.validate(transformed);

                if (validation.valid) {
                    // Crear el pago
                    await PurchasePaymentsModelV4.create([transformed]);
                    
                    // ✅ ACTUALIZAR LA COMPRA: Agregar el pago al array purchase_payments
                    if (transformed.purchase_id) {
                        try {
                            await PurchaseModelV4.updateOne(
                                { _id: transformed.purchase_id },
                                { $addToSet: { purchase_payments: transformed._id } }
                            );
                        } catch (updateError) {
                            logger.warning(`No se pudo actualizar compra ${transformed.purchase_id} con pago ${transformed._id}: ${updateError.message}`);
                        }
                    }
                    
                    migrated++;
                    
                    if (migrated % 10 === 0) {
                        logger.progress(migrated, pendingPayments.length, 'Pagos');
                    }
                } else {
                    logger.warning(`❌ Pago ${payment._id} omitido: ${validation.errors.join(', ')}`);
                    errors++;
                }
            } catch (error) {
                logger.error(`❌ Error al migrar pago ${payment._id}: ${error.message}`);
                errors++;
            }
        }

        logger.success('=== RESULTADO FINAL ===');
        logger.success(`✅ ${migrated}/${pendingPayments.length} pagos migrados exitosamente`);
        if (errors > 0) {
            logger.warning(`⚠️  ${errors} pagos con errores`);
        }
        
        logger.endLog();

    } catch (error) {
        logger.error('❌ Error crítico en migración de pagos de compras', error);
        throw error;
    } finally {
        if (v3Connection || v4Connection) {
            await config.closeConnections();
        }
    }
}

async function rebuildPurchaseIdMapper(v4Connection, companyId) {
    try {
        logger.info('Reconstruyendo mapeo de IDs de compras...');
        
        // Obtener todas las compras de V4 para reconstruir el mapeo
        const PurchaseModelV4 = v4Connection.model('Purchase');
        const purchasesV4 = await PurchaseModelV4.find({ 
            company: companyId 
        }).select('_id').lean();

        // Asumir que los IDs se conservaron (V3 _id = V4 _id)
        for (const purchase of purchasesV4) {
            idMapper.set('Purchase', purchase._id.toString(), purchase._id);
        }

        logger.info(`✅ ${purchasesV4.length} compras mapeadas para referencias`);
    } catch (error) {
        logger.error('❌ Error reconstruyendo mapeo de compras', error);
    }
}

// Función para limpiar documentos V3 (copia local)
function cleanV3Document(obj, isFirstCall = true) {
    if (obj === null || obj === undefined) {
        return obj;
    }

    if (isFirstCall && typeof obj === 'object') {
        try {
            obj = JSON.parse(JSON.stringify(obj));
        } catch (e) {
            console.warn('cleanV3Document: No se pudo serializar objeto, continuando...', e.message);
        }
    }

    if (obj._bsontype === 'ObjectId' ||
        (obj.constructor && obj.constructor.name === 'ObjectId') ||
        (typeof obj.toHexString === 'function' && typeof obj.toString === 'function' && obj.id)) {
        return obj.toString();
    }

    if (obj instanceof Date || obj._bsontype === 'Date') {
        return obj instanceof Date ? obj.toISOString() : new Date(obj).toISOString();
    }

    if (Array.isArray(obj)) {
        return obj.map(item => cleanV3Document(item, false));
    }

    if (typeof obj === 'object') {
        const cleaned = {};
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                cleaned[key] = cleanV3Document(obj[key], false);
            }
        }
        return cleaned;
    }

    return obj;
}

// Ejecutar si se llama directamente
if (require.main === module) {
    migratePurchasePaymentsOnly().catch(error => {
        console.error('Error:', error);
        process.exit(1);
    });
}

module.exports = { migratePurchasePaymentsOnly };

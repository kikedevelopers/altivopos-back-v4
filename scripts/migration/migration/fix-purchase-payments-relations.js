const config = require('./config');
const logger = require('./utils/logger');

/**
 * Script para reparar las relaciones entre compras y pagos
 * Actualiza el array purchase_payments en las compras con los IDs de los pagos correspondientes
 */

async function fixPurchasePaymentsRelations() {
    const companyId = "652abe8784352c09f543bb02"; // Tu company ID
    let v4Connection = null;
    
    try {
        logger.startLog(companyId);
        logger.info('=== REPARANDO RELACIONES COMPRAS ↔ PAGOS ===');
        
        // Conectar
        v4Connection = await config.connectV4();
        
        const { ObjectId } = require('mongodb');
        
        // Modelos
        const PurchaseModelV4 = v4Connection.model('Purchase');
        const PurchasePaymentsModelV4 = v4Connection.model('PurchasePayments');

        // Obtener todas las compras de la empresa
        const purchases = await PurchaseModelV4.find({ 
            company: companyId 
        }).select('_id purchase_payments').lean();
        
        logger.info(`Encontradas ${purchases.length} compras para revisar`);

        // Obtener todos los pagos agrupados por purchase_id
        const payments = await PurchasePaymentsModelV4.find({ 
            company: companyId 
        }).select('_id purchase_id').lean();
        
        logger.info(`Encontrados ${payments.length} pagos para mapear`);

        // Agrupar pagos por purchase_id
        const paymentsByPurchase = {};
        for (const payment of payments) {
            const purchaseId = payment.purchase_id.toString();
            if (!paymentsByPurchase[purchaseId]) {
                paymentsByPurchase[purchaseId] = [];
            }
            paymentsByPurchase[purchaseId].push(payment._id);
        }

        let updated = 0;
        let alreadyCorrect = 0;
        let errors = 0;

        logger.info('Iniciando reparación de relaciones...');

        for (const purchase of purchases) {
            try {
                const purchaseId = purchase._id.toString();
                const expectedPayments = paymentsByPurchase[purchaseId] || [];
                const currentPayments = purchase.purchase_payments || [];
                
                // Convertir a strings para comparar
                const currentPaymentIds = currentPayments.map(id => id.toString());
                const expectedPaymentIds = expectedPayments.map(id => id.toString());
                
                // Verificar si ya están correctos
                const areEqual = currentPaymentIds.length === expectedPaymentIds.length &&
                    currentPaymentIds.every(id => expectedPaymentIds.includes(id));
                
                if (areEqual) {
                    alreadyCorrect++;
                    continue;
                }
                
                // Actualizar la compra con los pagos correctos
                await PurchaseModelV4.updateOne(
                    { _id: purchase._id },
                    { $set: { purchase_payments: expectedPayments } }
                );
                
                updated++;
                
                if (expectedPayments.length > 0) {
                    logger.info(`✅ Compra ${purchaseId}: ${expectedPayments.length} pagos vinculados`);
                } else {
                    logger.debug(`Compra ${purchaseId}: sin pagos (correcto)`);
                }
                
                // Mostrar progreso cada 50 compras
                if ((updated + alreadyCorrect) % 50 === 0) {
                    logger.progress(updated + alreadyCorrect, purchases.length, 'Compras procesadas');
                }
                
            } catch (error) {
                logger.error(`❌ Error al actualizar compra ${purchase._id}: ${error.message}`);
                errors++;
            }
        }

        logger.success('=== RESULTADO FINAL ===');
        logger.success(`✅ ${updated} compras actualizadas`);
        logger.success(`✅ ${alreadyCorrect} compras ya estaban correctas`);
        if (errors > 0) {
            logger.warning(`⚠️  ${errors} compras con errores`);
        }
        
        // Verificación final
        logger.info('Realizando verificación final...');
        const verification = await verifyRelations(v4Connection, companyId);
        
        if (verification.success) {
            logger.success(`🎉 VERIFICACIÓN EXITOSA: ${verification.totalPurchases} compras con relaciones correctas`);
        } else {
            logger.warning(`⚠️  VERIFICACIÓN: ${verification.issues} compras con problemas de relación`);
        }
        
        logger.endLog();

    } catch (error) {
        logger.error('❌ Error crítico en reparación de relaciones', error);
        throw error;
    } finally {
        if (v4Connection) {
            await config.closeConnections();
        }
    }
}

async function verifyRelations(v4Connection, companyId) {
    try {
        const PurchaseModelV4 = v4Connection.model('Purchase');
        const PurchasePaymentsModelV4 = v4Connection.model('PurchasePayments');
        
        // Obtener compras con sus pagos
        const purchases = await PurchaseModelV4.find({ 
            company: companyId 
        }).select('_id purchase_payments').lean();
        
        let issues = 0;
        
        for (const purchase of purchases) {
            // Verificar que todos los pagos en purchase_payments existen y apuntan a esta compra
            const paymentIds = purchase.purchase_payments || [];
            
            if (paymentIds.length > 0) {
                const actualPayments = await PurchasePaymentsModelV4.find({
                    _id: { $in: paymentIds },
                    purchase_id: purchase._id
                }).countDocuments();
                
                if (actualPayments !== paymentIds.length) {
                    logger.warning(`Compra ${purchase._id}: ${paymentIds.length} pagos esperados, ${actualPayments} encontrados`);
                    issues++;
                }
            }
        }
        
        return {
            success: issues === 0,
            totalPurchases: purchases.length,
            issues
        };
        
    } catch (error) {
        logger.error('Error en verificación:', error);
        return { success: false, issues: -1 };
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    fixPurchasePaymentsRelations().catch(error => {
        console.error('Error:', error);
        process.exit(1);
    });
}

module.exports = { fixPurchasePaymentsRelations };

/**
 * Script para corregir facturas de crédito con balance negativo
 * 
 * Uso: node scripts/fixNegativeBalanceCredits.js <company_id>
 * 
 * Este script:
 * 1. Busca todas las facturas de crédito (credit_info.is_credit: true) con balance negativo
 * 2. Que tengan al menos un pago en invoice_payments
 * 3. Recalcula el balance como: total - sum(payments.amount)
 * 4. Genera un log de los créditos modificados en un archivo .txt
 */

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

// Cargar configuración de entorno
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const InvoiceModel = require('../database/models/Invoices');
const InvoicePaymentModel = require('../database/models/InvoicePayments');

// Obtener company_id de los argumentos
const company_id = process.argv[2];

if (!company_id) {
    console.error('❌ Error: Debe proporcionar el company_id como parámetro');
    console.error('Uso: node scripts/fixNegativeBalanceCredits.js <company_id>');
    process.exit(1);
}

// Validar que sea un ObjectId válido
if (!mongoose.Types.ObjectId.isValid(company_id)) {
    console.error('❌ Error: El company_id proporcionado no es un ObjectId válido');
    process.exit(1);
}

// Nombre del archivo de log
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const logFileName = `fix_negative_balance_${company_id}_${timestamp}.txt`;
const logFilePath = path.join(__dirname, logFileName);

// Buffer para el log
let logContent = '';

function log(message) {
    console.log(message);
    logContent += message + '\n';
}

async function connectDB() {
    try {
        // Usar la misma lógica de conexión que database/config.js
        const NODE_ENV = process.env.NODE_ENV;
        const DB_HOST = process.env.DB_HOST;
        const DB_NAME = process.env.DB_NAME;
        
        let mongoUri;
        
        if (DB_HOST && DB_NAME) {
            // Formato usado en el proyecto: con authSource=admin en producción
            mongoUri = (NODE_ENV !== "development") 
                ? `mongodb://altivopos_admindb:Alt1v0p02m0ng0DB@${DB_HOST}/${DB_NAME}` 
                : `${DB_HOST}/${DB_NAME}?replicaSet=rs0`;
        } else {
            // Formato alternativo
            mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/altivopos';
        }
        
        log(`🔗 Conectando a: ${mongoUri.replace(/\/\/.*@/, '//***@')}`); // Ocultar credenciales en log
        await mongoose.connect(mongoUri);
        log(`✅ Conectado a MongoDB`);
    } catch (error) {
        log(`❌ Error al conectar a MongoDB: ${error.message}`);
        process.exit(1);
    }
}

async function fixNegativeBalanceCredits() {
    log('='.repeat(80));
    log(`SCRIPT: Corrección de Balances Negativos en Créditos`);
    log(`Fecha: ${new Date().toLocaleString('es-CO')}`);
    log(`Company ID: ${company_id}`);
    log('='.repeat(80));
    log('');

    try {
        // Buscar facturas de crédito con balance negativo y que tengan pagos
        const invoicesWithNegativeBalance = await InvoiceModel.find({
            company: new mongoose.Types.ObjectId(company_id),
            'credit_info.is_credit': true,
            balance: { $lt: 0 },
            isArchived: false,
            'invoice_payments.0': { $exists: true } // Que tenga al menos un pago
        })
        .select({
            _id: 1,
            order_number: 1,
            remission_number: 1,
            total: 1,
            balance: 1,
            invoice_payments: 1,
            customer: 1,
            createdAt: 1
        })
        .populate({
            path: 'invoice_payments',
            match: { isArchived: false },
            select: { amount: 1, createdAt: 1 }
        })
        .populate({
            path: 'customer',
            select: { name: 1 }
        })
        .lean();

        log(`📊 Facturas encontradas con balance negativo: ${invoicesWithNegativeBalance.length}`);
        log('');

        if (invoicesWithNegativeBalance.length === 0) {
            log('✅ No hay facturas con balance negativo que corregir.');
            return { fixed: 0, errors: 0 };
        }

        let fixedCount = 0;
        let errorCount = 0;

        log('-'.repeat(80));
        log('DETALLE DE CORRECCIONES:');
        log('-'.repeat(80));

        for (const invoice of invoicesWithNegativeBalance) {
            try {
                // Calcular suma de pagos
                const totalPayments = (invoice.invoice_payments || []).reduce(
                    (sum, payment) => sum + (payment?.amount || 0),
                    0
                );

                // Calcular balance correcto
                const correctBalance = Math.max(0, invoice.total - totalPayments);

                // Log del cambio
                log('');
                log(`📄 Factura #${invoice.remission_number || invoice.order_number}`);
                log(`   ID: ${invoice._id}`);
                log(`   Cliente: ${invoice.customer?.name || 'Sin cliente'}`);
                log(`   Fecha: ${new Date(invoice.createdAt).toLocaleDateString('es-CO')}`);
                log(`   Total: $${invoice.total.toLocaleString('es-CO')}`);
                log(`   Pagos: $${totalPayments.toLocaleString('es-CO')} (${invoice.invoice_payments?.length || 0} pagos)`);
                log(`   Balance anterior: $${invoice.balance.toLocaleString('es-CO')} ❌`);
                log(`   Balance correcto: $${correctBalance.toLocaleString('es-CO')} ✅`);

                // Actualizar en la base de datos
                const updateResult = await InvoiceModel.updateOne(
                    { _id: invoice._id },
                    { $set: { balance: correctBalance } }
                );

                if (updateResult.modifiedCount > 0) {
                    log(`   ✅ CORREGIDO`);
                    fixedCount++;
                } else {
                    log(`   ⚠️ No se modificó (ya estaba correcto o error)`);
                }

            } catch (error) {
                log(`   ❌ ERROR: ${error.message}`);
                errorCount++;
            }
        }

        log('');
        log('='.repeat(80));
        log('RESUMEN:');
        log('='.repeat(80));
        log(`✅ Facturas corregidas: ${fixedCount}`);
        log(`❌ Errores: ${errorCount}`);
        log(`📊 Total procesadas: ${invoicesWithNegativeBalance.length}`);
        log('');

        return { fixed: fixedCount, errors: errorCount };

    } catch (error) {
        log(`❌ Error general: ${error.message}`);
        throw error;
    }
}

async function main() {
    try {
        await connectDB();
        const result = await fixNegativeBalanceCredits();
        
        // Guardar log en archivo
        fs.writeFileSync(logFilePath, logContent, 'utf8');
        console.log('');
        console.log(`📝 Log guardado en: ${logFilePath}`);
        
        process.exit(result.errors > 0 ? 1 : 0);
    } catch (error) {
        console.error('Error fatal:', error);
        
        // Intentar guardar el log incluso si hay error
        try {
            fs.writeFileSync(logFilePath, logContent, 'utf8');
            console.log(`📝 Log guardado en: ${logFilePath}`);
        } catch (e) {
            console.error('No se pudo guardar el log:', e.message);
        }
        
        process.exit(1);
    } finally {
        await mongoose.disconnect();
    }
}

main();

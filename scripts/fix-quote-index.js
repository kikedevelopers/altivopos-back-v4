/**
 * Script de migración para corregir el índice de order_number
 * 
 * Ejecutar este script UNA VEZ para eliminar el índice antiguo y crear el nuevo
 * 
 * Instrucciones:
 * 1. Detener la aplicación
 * 2. Ejecutar: node scripts/fix-quote-index.js
 * 3. Iniciar la aplicación
 */

const mongoose = require('mongoose');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/altivopos';

async function fixQuoteIndex() {
    try {
        console.log('🔌 Conectando a MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('✅ Conectado a MongoDB');

        const db = mongoose.connection.db;
        const invoicesCollection = db.collection('invoices');

        // Verificar índices existentes
        console.log('\n📋 Índices actuales:');
        const existingIndexes = await invoicesCollection.indexes();
        existingIndexes.forEach(index => {
            if (index.name.includes('order_number') || index.name.includes('quote_number')) {
                console.log(`  - ${index.name}:`, JSON.stringify(index.key),
                    index.sparse ? '(sparse)' : '',
                    index.partialFilterExpression ? '(partial)' : '');
            }
        });

        // Intentar eliminar el índice antiguo
        console.log('\n🗑️  Eliminando índice antiguo...');
        try {
            await invoicesCollection.dropIndex('company_1_order_number_1');
            console.log('✅ Índice antiguo eliminado');
        } catch (error) {
            if (error.code === 27) {
                console.log('⚠️  El índice no existe (ya fue eliminado)');
            } else {
                throw error;
            }
        }

        // Crear el nuevo índice con partialFilterExpression
        console.log('\n🔨 Creando nuevo índice con partialFilterExpression...');
        await invoicesCollection.createIndex(
            { company: 1, order_number: 1 },
            {
                name: 'company_1_order_number_1',
                unique: true,
                partialFilterExpression: {
                    order_number: { $exists: true }
                }
            }
        );
        console.log('✅ Nuevo índice creado correctamente');

        // Verificar el nuevo índice
        console.log('\n✅ Índices después de la migración:');
        const newIndexes = await invoicesCollection.indexes();
        newIndexes.forEach(index => {
            if (index.name.includes('order_number') || index.name.includes('quote_number')) {
                console.log(`  - ${index.name}:`);
                console.log(`    Keys:`, JSON.stringify(index.key));
                console.log(`    Unique:`, index.unique || false);
                if (index.partialFilterExpression) {
                    console.log(`    PartialFilter:`, JSON.stringify(index.partialFilterExpression));
                }
                if (index.sparse) {
                    console.log(`    Sparse:`, index.sparse);
                }
            }
        });

        console.log('\n✅ Migración completada exitosamente');
        console.log('\n📝 Próximos pasos:');
        console.log('   1. Reiniciar la aplicación');
        console.log('   2. Probar crear múltiples cotizaciones para la misma compañía');

    } catch (error) {
        console.error('\n❌ Error durante la migración:', error);
        process.exit(1);
    } finally {
        await mongoose.disconnect();
        console.log('\n🔌 Desconectado de MongoDB');
        process.exit(0);
    }
}

fixQuoteIndex();

// test_connection.js
const config = require('./config');
const mongoose = require('mongoose');

/**
 * Script para probar la conexión a la base de datos
 * Uso: node test_connection.js
 */

async function testConnection() {
    try {
        console.log('\n=== PRUEBA DE CONEXIÓN A LA BASE DE DATOS ===');
        
        // Conectar a V3
        console.log('\n--- Conectando a la base de datos V3 ---');
        const v3Connection = await config.connectV3();
        
        // Mostrar información detallada de la conexión V3
        console.log('\n--- Información de la conexión V3 ---');
        console.log(`Host: ${v3Connection.host}`);
        console.log(`Puerto: ${v3Connection.port}`);
        console.log(`Nombre de la base de datos: ${v3Connection.name}`);
        
        // Verificar si estamos conectados a la base de datos correcta
        try {
            // Contar documentos en la colección purchases
            const Purchases = config.getV3Model('Purchases');
            const count = await Purchases.countDocuments();
            console.log(`La colección 'purchases' tiene ${count} documentos`);
            
            if (count > 15000) {
                console.log(`✓ El conteo de documentos (${count}) sugiere que esta es la base de datos de PRODUCCIÓN.`);
            } else if (count > 5000) {
                console.log(`⚠️ El conteo de documentos (${count}) sugiere que esta es la base de datos de DESARROLLO.`);
            } else {
                console.log(`⚠️ El conteo de documentos (${count}) es bajo. Verifica que estás conectado a la base de datos correcta.`);
            }
            
            // Buscar un documento específico
            const testId = '6934ad623faa5edd89adfcc3';
            try {
                const purchase = await Purchases.findById(testId);
                if (purchase) {
                    console.log(`✓ Se encontró la compra con ID: ${testId}`);
                    console.log(`Detalles: ${purchase.provider?.name || 'Sin nombre'}, Total: ${purchase.total || 0}`);
                } else {
                    console.log(`✗ No se encontró la compra con ID: ${testId}`);
                }
            } catch (err) {
                console.log(`Error al buscar la compra: ${err.message}`);
            }
            
        } catch (err) {
            console.log(`Error al verificar la base de datos: ${err.message}`);
        }
        
        // Cerrar conexiones
        await config.closeConnections();
        console.log('\n✓ Prueba completada. Conexiones cerradas.');
        
    } catch (error) {
        console.error(`\n✗ ERROR: ${error.message}`);
        
        // Intentar cerrar conexiones en caso de error
        try {
            await config.closeConnections();
        } catch (e) {
            // Ignorar errores al cerrar
        }
    }
}

// Ejecutar la función principal
testConnection();

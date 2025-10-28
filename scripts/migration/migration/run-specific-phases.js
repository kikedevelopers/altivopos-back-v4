const ClientMigration = require('./migrate-client');

/**
 * Script para ejecutar fases específicas de la migración
 * Útil para reejecutar solo ciertas fases sin perder datos ya migrados
 */

async function runSpecificPhases() {
    const companyId = "652abe8784352c09f543bb02"; // Tu company ID
    
    try {
        // EJECUTAR DESDE LA FASE 4 HASTA LA 8 (después de borrar compras y pagos)
        console.log('=== EJECUTANDO FASES 4-8 (REINICIO DESDE FASE 4) ===');
        const migration = new ClientMigration(companyId, {
            startFromPhase: 4,
            endAtPhase: 8
        });
        await migration.run();
        
    } catch (error) {
        console.error('Error en migración específica:', error);
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    runSpecificPhases();
}

module.exports = { runSpecificPhases };

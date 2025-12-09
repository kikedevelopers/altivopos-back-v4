const ClientMigration = require('./migrate-client');
// ssh -i kikedevs -L 27017:localhost:27017 kike@apiv3.facill.co
const runMigration = async () => {
    try {
        const companyId = '616ecdc3b5c06e15c34e1a34';
        if (!companyId) {
            console.error('Error: Debes proporcionar el ID de la compañía.');
            process.exit(1);
        }

        // ✅ REINICIAR DESDE FASE 4 (después de borrar compras y pagos)
        const migration = new ClientMigration(companyId, {
            startFromPhase: 6,
            endAtPhase: 8
        });
        await migration.run();
    } catch (error) {
        console.error('Error crítico en la migración:', error);
        process.exit(1);
    }
};

runMigration();

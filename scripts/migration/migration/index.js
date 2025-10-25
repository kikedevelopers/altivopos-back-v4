const ClientMigration = require('./migrate-client');
// ssh -i kikedevs -L 27017:localhost:27017 kike@apiv3.facill.co
const runMigration = async () => {
    try {
        const companyId ='667a2080a6eaa59416cab38a';
        if (!companyId) {
            console.error('Error: Debes proporcionar el ID de la compañía.');
            process.exit(1);
        }

        const migration = new ClientMigration(companyId);
        await migration.run();
    } catch (error) {
        console.error('Error crítico en la migración:', error);
        process.exit(1);
    }
};

runMigration();

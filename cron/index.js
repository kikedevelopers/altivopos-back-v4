/**
 * Archivo principal para inicializar todos los cronjobs de la aplicación
 */
const { initDailyTotalCashCloseCron } = require('./dailyTotalCashClose');
const logger = require('../utils/logger');

/**
 * Inicializa todos los cronjobs de la aplicación
 */
function initCronJobs() {
    try {
        // Iniciar el cronjob de cierre total diario
        initDailyTotalCashCloseCron();
        
        logger.info('Todos los cronjobs han sido inicializados correctamente');
    } catch (error) {
        logger.error(`Error al inicializar cronjobs: ${error.message}`);
    }
}

module.exports = {
    initCronJobs
};

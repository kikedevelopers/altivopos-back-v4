/**
 * Archivo principal para inicializar todos los cronjobs de la aplicación
 */
const { initDailyTotalCashCloseCron } = require('./dailyTotalCashClose');
const dailyInventoryClose = require('./dailyInventoryClose');
const logger = require('../utils/logger');

/**
 * Inicializa todos los cronjobs de la aplicación
 */
function initCronJobs() {
    try {
        // Iniciar el cronjob de cierre total diario
        initDailyTotalCashCloseCron();
        
        // Iniciar el cronjob de cierre diario de inventario
        dailyInventoryClose.start();
        logger.info('Cronjob de cierre diario de inventario iniciado');
        
        logger.info('Todos los cronjobs han sido inicializados correctamente');
    } catch (error) {
        logger.error(`Error al inicializar cronjobs: ${error.message}`);
    }
}

module.exports = {
    initCronJobs
};

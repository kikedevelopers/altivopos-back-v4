const cron = require('node-cron');
const mongoose = require('mongoose');
const SaveTotalDailyCashClose = require('../controllers/TotalDailyCashCloseController/clases/SaveTotalDailyCashClose');
const CompanyModel = require('../database/models/Company');
const DailyCashCloseModel = require('../database/models/DailyCashClose');
const logger = require('../utils/logger');

/**
 * Ejecuta el cierre total diario para una compañía específica
 * @param {string} company_id - ID de la compañía
 * @returns {Promise<boolean>} - true si se ejecutó correctamente, false si hubo error o no había cierres individuales
 */
async function executeTotalDailyCashClose(company_id) {
    try {
        // Verificar si hay cierres individuales para la fecha actual
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        
        // Contar cuántos cierres individuales hay para esta compañía en el día actual
        const dailyClosesCount = await DailyCashCloseModel.countDocuments({
            company: company_id,
            date: { $gte: today, $lt: tomorrow },
            isArchived: false
        });
        
        // Si no hay cierres individuales, no crear el cierre total
        if (dailyClosesCount === 0) {
            logger.info(`No hay cierres individuales para la compañía ${company_id} en el día ${today.toISOString()}. No se creará cierre total.`);
            return false;
        }
        
        // Crear instancia de la clase que maneja el cierre total
        const saveTotalDailyCashClose = new SaveTotalDailyCashClose();
        
        // Ejecutar el cierre total
        await saveTotalDailyCashClose.exec({
            company_id,
            user_id: "000000000000000000000000", // El cierre es automático, no hay usuario
            user_name: 'Sistema Automático'
        });
        
        logger.info(`Cierre total diario ejecutado automáticamente para la compañía ${company_id}`);
        return true;
    } catch (error) {
        logger.error(`Error al ejecutar cierre total diario para compañía ${company_id}: ${error.message}`);
        return false;
    }
}

/**
 * Inicia el cronjob para ejecutar el cierre total diario
 * Se ejecuta todos los días a las 11:50 PM
 */
function initDailyTotalCashCloseCron() {
    // Programar el cronjob para las 11:50 PM todos los días (50 23 * * *)
    cron.schedule('50 23 * * *', async () => {
        try {
            logger.info('Iniciando proceso de cierre total diario automático');
            
            // Obtener todas las compañías activas
            const companies = await CompanyModel.find({ isArchived: false });
            
            // Contador para estadísticas
            let successCount = 0;
            let skipCount = 0;
            let errorCount = 0;
            
            // Ejecutar cierre para cada compañía
            for (const company of companies) {
                try {
                    const result = await executeTotalDailyCashClose(company._id);
                    if (result) {
                        successCount++;
                    } else {
                        skipCount++;
                    }
                } catch (error) {
                    logger.error(`Error en cierre para compañía ${company._id}: ${error.message}`);
                    errorCount++;
                }
            }
            
            // Registrar estadísticas
            logger.info(`Proceso de cierre total diario completado. Éxitos: ${successCount}, Omitidos: ${skipCount}, Errores: ${errorCount}`);
        } catch (error) {
            logger.error(`Error general en el proceso de cierre total diario: ${error.message}`);
        }
    }, {
        scheduled: true,
        timezone: "America/Caracas" // Ajustar a la zona horaria correcta
    });
    
    logger.info('Cronjob de cierre total diario programado para las 11:50 PM');
}

module.exports = {
    initDailyTotalCashCloseCron
};

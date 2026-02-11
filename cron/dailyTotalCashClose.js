const cron = require('node-cron');
const mongoose = require('mongoose');
const SaveTotalDailyCashClose = require('../controllers/TotalDailyCashCloseController/clases/SaveTotalDailyCashClose');
const SaveDailyCashClose = require('../controllers/DailyCashCloseController/clases/SaveDailyCashClose');
const CompanyModel = require('../database/models/Company');
const DailyCashCloseModel = require('../database/models/DailyCashClose');
const InvoicePaymentsModel = require('../database/models/InvoicePayments');
const InvoicesModel = require('../database/models/Invoices');
const PurchasePaymentsModel = require('../database/models/PurchasePayments');
const VariableExpenseModel = require('../database/models/VariableExpense');
const MovementModel = require('../database/models/Movement');
const UsersModel = require('../database/models/Users');
const EmployeesModel = require('../database/models/Employees');
const logger = require('../utils/logger');

/**
 * Genera cierres individuales automáticos para usuarios que tuvieron actividad hoy pero no cerraron
 * @param {string} company_id - ID de la compañía
 * @returns {Promise<number>} - Cantidad de cierres individuales generados
 */
async function generateMissingIndividualCloses(company_id) {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const companyOid = new mongoose.Types.ObjectId(company_id);

        // Obtener IDs de usuarios que ya cerraron hoy
        const existingCloses = await DailyCashCloseModel.find({
            company: company_id,
            date: { $gte: today, $lt: tomorrow },
            status: 'closed'
        }).select('created_by._id').lean();

        const closedUserIds = new Set(existingCloses.map(c => c.created_by?._id?.toString()).filter(Boolean));

        // Buscar todos los usuarios con actividad hoy
        const [invPayUsers, creditInvUsers, purchPayUsers, varExpUsers, transferUsers] = await Promise.all([
            InvoicePaymentsModel.distinct('registered_by._id', {
                company: companyOid, createdAt: { $gte: today, $lt: tomorrow }, isArchived: { $ne: true }
            }),
            InvoicesModel.distinct('created_by._id', {
                company: companyOid, createdAt: { $gte: today, $lt: tomorrow }, isArchived: false
            }),
            PurchasePaymentsModel.distinct('registered_by._id', {
                company: companyOid, createdAt: { $gte: today, $lt: tomorrow }, isArchived: { $ne: true }
            }),
            VariableExpenseModel.distinct('created_by._id', {
                company: companyOid, createdAt: { $gte: today, $lt: tomorrow }, isArchived: { $ne: true }
            }),
            MovementModel.distinct('source', {
                company: companyOid, createdAt: { $gte: today, $lt: tomorrow }, movement_type: 'transfer', isArchived: { $ne: true }
            })
        ]);

        // Unificar IDs pendientes
        const pendingIds = new Set();
        [invPayUsers, creditInvUsers, purchPayUsers, varExpUsers, transferUsers].forEach(arr => {
            arr.forEach(id => {
                const idStr = id?.toString();
                if (idStr && !closedUserIds.has(idStr)) pendingIds.add(idStr);
            });
        });

        if (pendingIds.size === 0) return 0;

        // Obtener nombres de usuarios pendientes
        const pendingOids = Array.from(pendingIds).map(id => new mongoose.Types.ObjectId(id));
        const [users, employees] = await Promise.all([
            UsersModel.find({ _id: { $in: pendingOids } }).select({ name: 1, last_name: 1 }).lean(),
            EmployeesModel.find({ _id: { $in: pendingOids } }).select({ name: 1, last_name: 1 }).lean()
        ]);

        const nameMap = new Map();
        [...users, ...employees].forEach(u => {
            nameMap.set(u._id.toString(), [u.name, u.last_name].filter(Boolean).join(' ').trim() || 'Usuario');
        });

        // Generar cierre individual para cada usuario pendiente
        let generatedCount = 0;
        for (const userId of pendingIds) {
            try {
                const userName = nameMap.get(userId) || 'Usuario';
                const saveDailyCashClose = new SaveDailyCashClose();
                await saveDailyCashClose.exec({
                    user: { _id: userId, name: userName },
                    company_id: company_id.toString(),
                    date: today.toISOString().split('T')[0]
                });
                generatedCount++;
                logger.info(`[Cron] Cierre individual automático generado para usuario ${userName} (${userId})`);
            } catch (err) {
                logger.error(`[Cron] Error al generar cierre individual para usuario ${userId}: ${err.message}`);
            }
        }

        return generatedCount;
    } catch (error) {
        logger.error(`[Cron] Error al generar cierres individuales faltantes: ${error.message}`);
        return 0;
    }
}

/**
 * Ejecuta el cierre total diario para una compañía específica
 * @param {string} company_id - ID de la compañía
 * @returns {Promise<boolean>} - true si se ejecutó correctamente, false si hubo error o no había cierres individuales
 */
async function executeTotalDailyCashClose(company_id) {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Primero, generar cierres individuales faltantes
        const generated = await generateMissingIndividualCloses(company_id);
        if (generated > 0) {
            logger.info(`[Cron] Se generaron ${generated} cierres individuales automáticos para compañía ${company_id}`);
        }
        
        // Contar cuántos cierres individuales hay para esta compañía en el día actual
        const dailyClosesCount = await DailyCashCloseModel.countDocuments({
            company: company_id,
            date: { $gte: today, $lt: tomorrow },
            status: 'closed'
        });
        
        // Si no hay cierres individuales, no crear el cierre total
        if (dailyClosesCount === 0) {
            logger.info(`No hay cierres individuales para la compañía ${company_id} en el día ${today.toISOString()}. No se creará cierre total.`);
            return false;
        }
        
        // Crear instancia de la clase que maneja el cierre total
        const saveTotalDailyCashClose = new SaveTotalDailyCashClose();
        
        // Ejecutar el cierre total (auto_update para actualizar si ya existe)
        await saveTotalDailyCashClose.exec({
            company_id,
            user_id: "000000000000000000000000",
            user_name: 'Sistema Automático',
            auto_update: true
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

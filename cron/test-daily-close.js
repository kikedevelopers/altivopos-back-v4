/**
 * Script para probar el cierre total diario automático
 * Este archivo es solo para pruebas y no debe usarse en producción
 */
const mongoose = require('mongoose');
const SaveTotalDailyCashClose = require('../controllers/TotalDailyCashCloseController/clases/SaveTotalDailyCashClose');
const CompanyModel = require('../database/models/Company');

// Conectar a la base de datos
require('../database/config');

/**
 * Ejecuta el cierre total diario para una compañía específica
 * @param {string} company_id - ID de la compañía
 * @returns {Promise<boolean>} - true si se ejecutó correctamente, false si hubo error o no había cierres individuales
 */
async function executeTotalDailyCashClose(company_id) {
    try {
        console.log(`Intentando ejecutar cierre total para compañía ${company_id}...`);
        
        // Crear instancia de la clase que maneja el cierre total
        const saveTotalDailyCashClose = new SaveTotalDailyCashClose();
        
        // Ejecutar el cierre total
        const result = await saveTotalDailyCashClose.exec({
            company_id,
            user_id: null, // El cierre es automático, no hay usuario
            user_name: 'Sistema Automático (Prueba)'
        });
        
        console.log(`Cierre total diario ejecutado correctamente para la compañía ${company_id}`);
        console.log('Resultado:', JSON.stringify(result, null, 2));
        return true;
    } catch (error) {
        console.error(`Error al ejecutar cierre total diario para compañía ${company_id}:`, error.message);
        return false;
    }
}

/**
 * Función principal para probar el cierre total diario
 */
async function testDailyTotalCashClose() {
    try {
        console.log('Iniciando prueba de cierre total diario automático...');
        
        // ID de compañía específico proporcionado por el usuario
        const companyId = '6780305200548e48bc642aa2';
        
        console.log(`Usando ID de compañía específico: ${companyId}`);
        
        // Verificar si la compañía existe
        const company = await CompanyModel.findById(companyId);
        
        if (!company) {
            console.log(`No se encontró la compañía con ID: ${companyId}`);
            process.exit(1);
        }
        
        console.log(`Compañía encontrada: ${company.name}`);
        
        // Ejecutar cierre para la compañía específica
        try {
            console.log(`Procesando compañía: ${company.name} (${company._id})`);
            const result = await executeTotalDailyCashClose(company._id.toString());
            if (result) {
                console.log('Cierre total diario ejecutado con éxito');
            }
        } catch (error) {
            console.error(`Error en cierre para compañía ${company._id}:`, error);
        }
        
        console.log('Proceso de prueba completado.');
    } catch (error) {
        console.error('Error general en el proceso de prueba:', error);
    } finally {
        // Desconectar de la base de datos
        await mongoose.disconnect();
        console.log('Desconectado de la base de datos');
    }
}

// Ejecutar la prueba
testDailyTotalCashClose();

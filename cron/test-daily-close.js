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
        
        // Mostrar información resumida del resultado
        console.log('Resultado del cierre total:');
        console.log('- ID:', result._id);
        console.log('- Fecha:', result.date);
        console.log('- Estado:', result.status);
        console.log('- Cierres incluidos:', result.included_closes ? result.included_closes.length : 0);
        console.log('- Transferencias:', result.transfer_details ? result.transfer_details.length : 0);
        
        // Mostrar información detallada del inventario
        if (result.inventory_summary) {
            console.log('\nRESUMEN DE INVENTARIO:');
            console.log('===============================');
            console.log(`Valor inicial: $${result.inventory_summary.initial_value.toFixed(2)}`);
            console.log(`Valor final: $${result.inventory_summary.final_value.toFixed(2)}`);
            console.log(`Ventas: $${result.inventory_summary.sales_value.toFixed(2)}`);
            console.log(`Compras: $${result.inventory_summary.purchases_value.toFixed(2)}`);
            console.log(`Costo: $${result.inventory_summary.cost_value.toFixed(2)}`);
            console.log(`Ganancia: $${result.inventory_summary.profit_value.toFixed(2)}`);
            console.log(`Variación de inventario: $${(result.inventory_summary.final_value - result.inventory_summary.initial_value).toFixed(2)}`);
        } else {
            console.log('\nNo hay datos de inventario disponibles');
        }
        
        // Mostrar los primeros 5 productos del inventario (si existen)
        if (result.inventory_details && result.inventory_details.length > 0) {
            console.log('\nDETALLES DE INVENTARIO (primeros 5 productos):');
            console.log('===============================');
            const productsToShow = Math.min(5, result.inventory_details.length);
            
            for (let i = 0; i < productsToShow; i++) {
                const product = result.inventory_details[i];
                console.log(`\nProducto: ${product.product_name}`);
                console.log(`- Stock inicial: ${product.initial_stock}`);
                console.log(`- Stock final: ${product.final_stock}`);
                console.log(`- Ventas: ${product.sales_quantity} unidades ($${product.sales_value.toFixed(2)})`);
                console.log(`- Compras: ${product.purchases_quantity} unidades ($${product.purchases_value.toFixed(2)})`);
                console.log(`- Costo unitario: $${product.cost.toFixed(2)}`);
                console.log(`- Ganancia: $${product.profit.toFixed(2)}`);
            }
            
            if (result.inventory_details.length > 5) {
                console.log(`\n... y ${result.inventory_details.length - 5} productos más.`);
            }
        }
        
        return true;
    } catch (error) {
        console.error(`Error al ejecutar cierre total diario para compañía ${company_id}:`, error.message);
        if (error.stack) {
            console.error('Stack trace:', error.stack);
        }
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

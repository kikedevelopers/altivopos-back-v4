/**
 * Script para probar el cierre diario de inventario manualmente
 * Ejecutar con: node cron/test-inventory-close.js
 */

const mongoose = require('mongoose')
const SaveCloseDailyInventory = require('../controllers/CloseDailyInventoryController/clases/SaveCloseDailyInventory')
const Company = require('../database/models/Company')
const Redis = require('../classes/Redis')
const config = require('../config')

// Conectar a la base de datos
mongoose.connect(config.mongoURI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('Conexión a MongoDB establecida'))
.catch(err => {
    console.error('Error al conectar a MongoDB:', err)
    process.exit(1)
})

/**
 * Función principal para ejecutar el cierre de inventario
 */
async function runInventoryClose() {
    console.log('Iniciando proceso de cierre diario de inventario manual...')
    console.log(`Fecha y hora de ejecución: ${new Date().toISOString()}`)
    
    let successCount = 0
    let errorCount = 0
    
    try {
        // Obtener todas las compañías activas
        const companies = await Company.find({ isArchived: false }).select('_id name')
        console.log(`Se encontraron ${companies.length} compañías activas`)
        
        // Procesar cada compañía
        for (const company of companies) {
            try {
                console.log(`\nProcesando compañía: ${company.name} (${company._id})`)
                
                // Crear instancia del servicio de cierre
                const saveCloseDailyInventory = new SaveCloseDailyInventory()
                
                // Ejecutar el cierre
                const result = await saveCloseDailyInventory.exec({
                    company_id: company._id,
                    user_id: null, // Cierre manual desde script
                    user_name: 'Script de Prueba'
                })
                
                console.log(`Cierre de inventario creado exitosamente para compañía ${company.name}`)
                console.log(`ID del cierre: ${result._id}`)
                console.log(`Inventario inicial: ${result.initial_inventory.toFixed(2)}`)
                console.log(`Inventario final: ${result.final_inventory.toFixed(2)}`)
                console.log(`Ventas totales: ${result.sales_total.toFixed(2)}`)
                console.log(`Costo total: ${result.cost_total.toFixed(2)}`)
                console.log(`Ganancia total: ${result.profit_total.toFixed(2)}`)
                console.log(`Compras totales: ${result.purchases_total.toFixed(2)}`)
                console.log(`Productos con movimientos: ${result.inventory_details.length}`)
                
                // Mostrar detalles de algunos productos (máximo 5)
                if (result.inventory_details.length > 0) {
                    console.log('\nDetalles de algunos productos:')
                    const sampleSize = Math.min(5, result.inventory_details.length)
                    for (let i = 0; i < sampleSize; i++) {
                        const detail = result.inventory_details[i]
                        console.log(`- ${detail.product_name}: Stock inicial ${detail.initial_stock}, Stock final ${detail.final_stock}, Ventas ${detail.sales_quantity}, Compras ${detail.purchases_quantity}`)
                    }
                }
                
                // Invalidar caché relacionado con inventario
                try {
                    // Usar el método estático deletePattern
                    await Redis.deletePattern(`${company._id}:inventory_*`)
                    console.log(`Caché de inventario invalidado para compañía ${company.name}`)
                } catch (redisError) {
                    console.error(`Error al invalidar caché para compañía ${company.name}:`, redisError)
                }
                
                successCount++
            } catch (companyError) {
                console.error(`Error al procesar compañía ${company.name}:`, companyError)
                console.error(companyError)
                errorCount++
            }
        }
        
        console.log('\nProceso de cierre diario de inventario manual completado')
        console.log(`Resumen: ${successCount} exitosos, ${errorCount} errores`)
    } catch (error) {
        console.error('Error general en el proceso de cierre diario de inventario manual:', error)
    } finally {
        // Cerrar la conexión a la base de datos
        mongoose.connection.close()
        console.log('Conexión a MongoDB cerrada')
    }
}

// Ejecutar la función principal
runInventoryClose()

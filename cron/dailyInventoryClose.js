const cron = require('node-cron')
const mongoose = require('mongoose')
const SaveCloseDailyInventory = require('../controllers/CloseDailyInventoryController/clases/SaveCloseDailyInventory')
const Company = require('../database/models/Company')
const Redis = require('../classes/Redis')

/**
 * Cronjob para ejecutar el cierre diario de inventario automáticamente
 * Se ejecuta todos los días a las 11:45 PM
 */
const dailyInventoryClose = cron.schedule('45 23 * * *', async () => {
    
    
    let successCount = 0
    let errorCount = 0
    let skippedCount = 0
    
    try {
        // Obtener todas las compañías activas
        const companies = await Company.find({ isArchived: false }).select('_id name')
        
        
        for (const company of companies) {
            try {
                
                
                // Crear instancia del servicio de cierre
                const saveCloseDailyInventory = new SaveCloseDailyInventory()
                
                // Ejecutar el cierre
                const result = await saveCloseDailyInventory.exec({
                    company_id: company._id,
                    user_id: null, // Cierre automático
                    user_name: 'Sistema Automático'
                })
                
                
                
                // Invalidar caché relacionado con inventario
                try {
                    // Usar el método estático deletePattern
                    await Redis.deletePattern(`${company._id}:inventory_*`)
                    
                } catch (redisError) {
                    console.error(`Error al invalidar caché para compañía ${company.name}:`, redisError)
                }
                
                successCount++
            } catch (companyError) {
                console.error(`Error al procesar compañía ${company.name}:`, companyError)
                errorCount++
            }
        }
        
        
    } catch (error) {
        console.error('Error general en el proceso de cierre diario de inventario automático:', error)
    }
}, {
    scheduled: false, // No iniciar automáticamente, se iniciará desde bin/www
    timezone: 'America/Caracas' // Ajustar a la zona horaria adecuada
})

module.exports = dailyInventoryClose

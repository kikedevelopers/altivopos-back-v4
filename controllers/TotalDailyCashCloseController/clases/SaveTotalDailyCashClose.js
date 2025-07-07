const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveTotalDailyCashClose {
    constructor() {
       
       this.total_daily_cash_close_model = require('../../../database/models/TotalDailyCashClose')
       this.daily_cash_close_model = require('../../../database/models/DailyCashClose')
       
       // Configurar fechas para filtrar cierres del día actual
       this.today = new Date()
       this.today.setHours(0, 0, 0, 0)
       
       this.tomorrow = new Date(this.today)
       this.tomorrow.setDate(this.tomorrow.getDate() + 1)
       
       console.log(`Fecha inicio: ${this.today.toISOString()}, Fecha fin: ${this.tomorrow.toISOString()}`)
    }

    /**
     * Ejecuta el proceso de guardar un cierre total del día
     * @param {Object} payload - Datos para el cierre total
     * @returns {Promise<Object>} - Cierre total guardado
     */
    async exec({ user, company_id, total_daily_cash_close_id }) {
        try {
            if (!isValidObjectId(company_id)) {
                throw new HttpError('El ID de la compañía no es válido.', 400)
            }

            // Si es una actualización, verificar que el cierre exista
            if (total_daily_cash_close_id) {
                if (!isValidObjectId(total_daily_cash_close_id)) {
                    throw new HttpError('El ID del cierre total no es válido.', 400)
                }
                
                const existingClosure = await this.total_daily_cash_close_model.findOne({
                    _id: total_daily_cash_close_id,
                    company: company_id
                })
                
                if (!existingClosure) {
                    throw new HttpError('El cierre total no existe.', 404)
                }
            }
            
            // Verificar si ya existe un cierre total para el día actual
            const existingTotalClose = await this.total_daily_cash_close_model.findOne({
                company: company_id,
                date: { $gte: this.today, $lt: this.tomorrow },
                _id: { $ne: total_daily_cash_close_id } // Excluir el cierre actual si es una actualización
            })
            
            if (existingTotalClose && !total_daily_cash_close_id) {
                throw new HttpError('Ya existe un cierre total para el día de hoy.', 400)
            }

            // Obtener todos los cierres individuales del día que no estén incluidos en otro cierre total
            const dailyCloses = await this.daily_cash_close_model.find({
                company: company_id,
                date: { $gte: this.today, $lt: this.tomorrow },
                status: 'closed'
            })
            
            if (dailyCloses.length === 0) {
                throw new HttpError('No hay cierres individuales para consolidar en el día actual.', 400)
            }
            
            console.log(`Se encontraron ${dailyCloses.length} cierres individuales para consolidar.`)
            
            // Imprimir los cierres para depuración
            console.log('Cierres encontrados:', JSON.stringify(dailyCloses.map(c => ({ 
                id: c._id, 
                created_by: c.created_by 
            })), null, 2));
            
            // Preparar los cierres individuales para incluirlos en el cierre total
            const included_closes = dailyCloses.map((close, index) => {
                console.log(`Procesando cierre #${index + 1}:`, close._id?.toString());
                console.log('created_by:', close.created_by);
                
                // Asegurarse de que created_by existe y tiene la estructura correcta
                if (!close.created_by || !close.created_by._id) {
                    console.error(`Error en cierre #${index + 1}: Sin usuario creador válido`, close._id?.toString());
                    // En lugar de lanzar un error, usamos el usuario actual como fallback
                    return {
                        _id: close._id,
                        user: {
                            _id: user._id,
                            name: user.full_name || user.name
                        },
                        total_cash_sales: close.total_cash_sales,
                        total_consignment_sales: close.total_consignment_sales,
                        total_credit_sales: close.total_credit_sales,
                        total_credit_payments: close.total_credit_payments,
                        total_previous_credit_payments: close.total_previous_credit_payments,
                        total_purchase_payments: close.total_purchase_payments,
                        total_variable_expenses: close.total_variable_expenses,
                        final_cash_balance: close.final_cash_balance,
                        date: close.date
                    };
                } else {
                    // Si el usuario existe, lo usamos directamente sin modificar su estructura
                    return {
                        _id: close._id,
                        user: close.created_by, // Usar directamente el objeto created_by sin modificar su estructura
                        total_cash_sales: close.total_cash_sales,
                        total_consignment_sales: close.total_consignment_sales,
                        total_credit_sales: close.total_credit_sales,
                        total_credit_payments: close.total_credit_payments,
                        total_previous_credit_payments: close.total_previous_credit_payments,
                        total_purchase_payments: close.total_purchase_payments,
                        total_variable_expenses: close.total_variable_expenses,
                        final_cash_balance: close.final_cash_balance,
                        date: close.date
                    };
                }
            })
            
            // Crear o actualizar el cierre total
            let totalDailyClose
            
            const totalDailyCloseData = {
                company: company_id,
                created_by: {
                    _id: user._id,
                    name: user.name
                },
                date: new Date(),
                status: 'closed',
                included_closes
            }
            
            if (total_daily_cash_close_id) {
                // Actualizar cierre existente
                totalDailyClose = await this.total_daily_cash_close_model.findByIdAndUpdate(
                    total_daily_cash_close_id,
                    totalDailyCloseData,
                    { new: true }
                )
                console.log(`Cierre total actualizado: ${totalDailyClose._id}`)
            } else {
                // Crear nuevo cierre
                totalDailyClose = await this.total_daily_cash_close_model.create(totalDailyCloseData)
                console.log(`Nuevo cierre total creado: ${totalDailyClose._id}`)
            }
            
            // Invalidar el caché de Redis para asegurar que los datos estén actualizados
            try {
                const Redis = require('../../../classes/Redis')
                // Usar el método estático deletePattern en lugar de crear una instancia
                await Redis.deletePattern(`total_daily_cash_close_${company_id}:*`)
                console.log('Caché de cierres totales invalidado correctamente')
            } catch (redisError) {
                console.error('Error al invalidar el caché de Redis:', redisError)
                // No lanzamos el error para no interrumpir el flujo principal
            }
            
            return totalDailyClose

        } catch (error) {
            console.error('Error al guardar el cierre total:', error)
            throw error
        }
    }
}

const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveTotalDailyCashClose {
    constructor() {
       
       this.total_daily_cash_close_model = require('../../../database/models/TotalDailyCashClose')
       this.daily_cash_close_model = require('../../../database/models/DailyCashClose')
       this.movement_model = require('../../../database/models/Movement')
       
       // Configurar fechas para filtrar cierres del día actual
       this.today = new Date()
       this.today.setHours(0, 0, 0, 0)
       
       this.tomorrow = new Date(this.today)
       this.tomorrow.setDate(this.tomorrow.getDate() + 1)
       
       console.log(`Fecha inicio: ${this.today.toISOString()}, Fecha fin: ${this.tomorrow.toISOString()}`)
    }

    /**
     * Ejecuta el proceso de guardar un cierre total del día
     * @param {Object} params - Parámetros para el cierre
     * @param {string} params.company_id - ID de la compañía
     * @param {string} params.user_id - ID del usuario que realiza el cierre (puede ser null si es automático)
     * @param {string} params.user_name - Nombre del usuario o sistema que realiza el cierre
     * @param {string} params.total_daily_cash_close_id - ID del cierre total (opcional, para actualización)
     * @returns {Promise<Object>} - Objeto con el resultado del cierre
     */
    async exec(params) {
        try {
            const { company_id, user_id, user_name = 'Sistema Automático', total_daily_cash_close_id } = params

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
                            _id: user_id || '000000000000000000000000', // ID ficticio para sistema
                            name: user_name || 'Sistema'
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
            
            // Obtener información del usuario que realiza el cierre
            let userName = user_name
            
            // Si hay un ID de usuario, obtener su información
            if (user_id) {
                this.user_model = require('../../../database/models/User')
                const user = await this.user_model.findById(user_id).select('name')
                if (!user) {
                    throw new HttpError('Usuario no encontrado', 404)
                }
                userName = user.name
            }
            
            // Obtener los traslados (transfers) del día con información de origen y destino
            const transfers = await this.movement_model.aggregate([
                {
                    $match: {
                        company: new mongoose.Types.ObjectId(company_id),
                        movement_type: 'transfer',
                        createdAt: { $gte: this.today, $lt: this.tomorrow },
                        isArchived: false
                    }
                },
                // Lookup para obtener información del origen
                {
                    $lookup: {
                        from: "companies",
                        localField: "source",
                        foreignField: "_id",
                        as: "source_company"
                    }
                },
                {
                    $lookup: {
                        from: "pockets",
                        localField: "source",
                        foreignField: "_id",
                        as: "source_pocket"
                    }
                },
                {
                    $lookup: {
                        from: "banks",
                        localField: "source",
                        foreignField: "_id",
                        as: "source_bank"
                    }
                },
                // Lookup para obtener información del destino
                {
                    $lookup: {
                        from: "companies",
                        localField: "target",
                        foreignField: "_id",
                        as: "target_company"
                    }
                },
                {
                    $lookup: {
                        from: "pockets",
                        localField: "target",
                        foreignField: "_id",
                        as: "target_pocket"
                    }
                },
                {
                    $lookup: {
                        from: "banks",
                        localField: "target",
                        foreignField: "_id",
                        as: "target_bank"
                    }
                },
                // Proyección para formatear la respuesta
                {
                    $project: {
                        _id: 1,
                        amount: 1,
                        created_by: 1,
                        createdAt: 1,
                        source: 1,
                        source_entity: 1,
                        target: 1,
                        target_entity: 1,
                        source_name: {
                            $cond: [
                                { $gt: [{ $size: "$source_company" }, 0] },
                                { $arrayElemAt: ["$source_company.name", 0] },
                                { $cond: [
                                    { $gt: [{ $size: "$source_pocket" }, 0] },
                                    { $arrayElemAt: ["$source_pocket.name", 0] },
                                    { $cond: [
                                        { $gt: [{ $size: "$source_bank" }, 0] },
                                        { $arrayElemAt: ["$source_bank.name", 0] },
                                        "Desconocido"
                                    ]}
                                ]}
                            ]
                        },
                        target_name: {
                            $cond: [
                                { $gt: [{ $size: "$target_company" }, 0] },
                                { $arrayElemAt: ["$target_company.name", 0] },
                                { $cond: [
                                    { $gt: [{ $size: "$target_pocket" }, 0] },
                                    { $arrayElemAt: ["$target_pocket.name", 0] },
                                    { $cond: [
                                        { $gt: [{ $size: "$target_bank" }, 0] },
                                        { $arrayElemAt: ["$target_bank.name", 0] },
                                        "Desconocido"
                                    ]}
                                ]}
                            ]
                        }
                    }
                }
            ])
            
            // Formatear los detalles de las transferencias para guardarlos
            const transfer_details = transfers.map(transfer => ({
                _id: transfer._id,
                amount: transfer.amount,
                source: {
                    _id: transfer.source,
                    name: transfer.source_name,
                    entity: transfer.source_entity
                },
                target: {
                    _id: transfer.target,
                    name: transfer.target_name,
                    entity: transfer.target_entity
                },
                created_by: transfer.created_by,
                createdAt: transfer.createdAt
            }))
            
            // Calcular el total de traslados
            const total_transfers = transfers.reduce((sum, transfer) => sum + (transfer.amount || 0), 0)
            console.log(`Total de traslados del día: ${total_transfers}, Cantidad: ${transfers.length}`)
            
            // Crear o actualizar el cierre total
            let totalDailyClose
            
            // Datos para el cierre total
            const totalDailyCloseData = {
                company: company_id,
                created_by: {
                    _id: user_id || '000000000000000000000000', // ID ficticio para sistema
                    name: userName
                },
                date: new Date(),
                status: 'closed',
                included_closes,
                total_transfers, // Agregar el total de traslados al cierre
                transfer_details // Agregar los detalles de las transferencias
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

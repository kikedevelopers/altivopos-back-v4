const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveTotalDailyCashClose {
    constructor() {
       
       this.total_daily_cash_close_model = require('../../../database/models/TotalDailyCashClose')
       this.daily_cash_close_model = require('../../../database/models/DailyCashClose')
       this.movement_model = require('../../../database/models/Movement')
       this.invoice_model = require('../../../database/models/Invoices')
       this.invoice_line_model = require('../../../database/models/InvoiceLines')
       this.product_model = require('../../../database/models/Product')
       this.purchase_model = require('../../../database/models/Purchases')
       this.purchase_line_model = require('../../../database/models/PurchaseLine')
       
       // Configurar fechas para filtrar cierres del día actual
       this.today = new Date()
       this.today.setHours(0, 0, 0, 0)
       
       this.tomorrow = new Date(this.today)
       this.tomorrow.setDate(this.tomorrow.getDate() + 1)
       
       // Configurar fecha de ayer para obtener el inventario inicial
       this.yesterday = new Date(this.today)
       this.yesterday.setDate(this.yesterday.getDate() - 1)
       
       console.log(`Fecha inicio: ${this.today.toISOString()}, Fecha fin: ${this.tomorrow.toISOString()}`)
    }

    /**
     * Calcula los datos de inventario para el cierre total
     * @param {string} company_id - ID de la compañía
     * @returns {Promise<Object>} - Objeto con los datos de inventario
     */
    async calculateInventoryData(company_id) {
        try {
            console.log('Calculando datos de inventario...');
            
            // 1. Obtener el cierre total del día anterior para tener el inventario inicial
            const previousClose = await this.total_daily_cash_close_model.findOne({
                company: company_id,
                date: { $gte: this.yesterday, $lt: this.today }
            }).sort({ date: -1 }).limit(1);
            
            // 2. Obtener todas las facturas del día
            const invoices = await this.invoice_model.find({
                company: company_id,
                createdAt: { $gte: this.today, $lt: this.tomorrow },
                isArchived: false
            }).select('_id credit_info');
            
            // Para el inventario, procesamos TODAS las facturas, incluyendo las de crédito
            // ya que los productos salen físicamente del inventario aunque el pago sea diferido
            const invoiceIds = invoices.map(inv => inv._id);
            console.log(`Se encontraron ${invoiceIds.length} facturas del día (incluyendo ventas a crédito).`);
            
            // 3. Obtener todas las líneas de factura del día
            const invoiceLines = await this.invoice_line_model.find({
                invoice_id: { $in: invoiceIds }
            });
            
            console.log(`Se encontraron ${invoiceLines.length} líneas de factura.`);
            
            // 4. Obtener todas las compras del día
            const purchases = await this.purchase_model.find({
                company: company_id,
                createdAt: { $gte: this.today, $lt: this.tomorrow },
                isArchived: false
            }).select('_id');
            
            const purchaseIds = purchases.map(p => p._id);
            console.log(`Se encontraron ${purchaseIds.length} compras del día.`);
            
            // 5. Obtener todas las líneas de compra del día
            const purchaseLines = await this.purchase_line_model.find({
                invoice_id: { $in: purchaseIds }
            });
            
            console.log(`Se encontraron ${purchaseLines.length} líneas de compra.`);
            
            // 6. Crear un conjunto de IDs de productos involucrados en transacciones
            const transactionProductIds = new Set();
            
            // Agregar productos de las líneas de factura
            for (const line of invoiceLines) {
                if (line.item_id) {
                    transactionProductIds.add(line.item_id.toString());
                }
            }
            
            // Agregar productos de las líneas de compra
            for (const line of purchaseLines) {
                if (line.item_id) {
                    transactionProductIds.add(line.item_id.toString());
                }
            }
            
            // Si hay productos compuestos en las facturas, agregar sus componentes
            for (const line of invoiceLines) {
                if (line.recipe && line.recipe.length > 0) {
                    for (const category of line.recipe) {
                        if (category.items && category.items.length > 0) {
                            for (const item of category.items) {
                                if (item._id) {
                                    transactionProductIds.add(item._id.toString());
                                }
                            }
                        }
                    }
                }
            }
            
            console.log(`Se encontraron ${transactionProductIds.size} productos involucrados en transacciones.`);
            
            // 7. Obtener solo los productos involucrados en transacciones
            const productIds = Array.from(transactionProductIds);
            const products = await this.product_model.find({
                _id: { $in: productIds },
                company: company_id,
                isArchived: false
            }).select('_id name stock cost prices');
            
            console.log(`Se obtuvieron ${products.length} productos de la base de datos.`);
            
            // 8. Crear un mapa para almacenar los datos de inventario por producto
            const inventoryMap = new Map();
            
            // 9. Inicializar el mapa solo con los productos involucrados en transacciones
            for (const product of products) {
                inventoryMap.set(product._id.toString(), {
                    product: product._id,
                    product_name: product.name,
                    initial_stock: product.stock, // Esto será actualizado si hay cierre anterior
                    final_stock: product.stock,
                    sales_quantity: 0,
                    purchases_quantity: 0,
                    cost: product.cost,
                    sales_value: 0,
                    purchases_value: 0,
                    profit: 0
                });
            }
            
            // 10. Si hay cierre anterior, actualizar el inventario inicial con esos datos
            if (previousClose && previousClose.inventory_details && previousClose.inventory_details.length > 0) {
                console.log('Usando datos de inventario del cierre anterior');
                
                for (const detail of previousClose.inventory_details) {
                    const productId = detail.product.toString();
                    if (inventoryMap.has(productId)) {
                        const productData = inventoryMap.get(productId);
                        productData.initial_stock = detail.final_stock;
                    }
                }
            }
            
            // 11. Procesar las ventas (ignorando recetas)
            for (const line of invoiceLines) {
                if (line.item_id) {
                    const productId = line.item_id.toString();
                    if (inventoryMap.has(productId)) {
                        const productData = inventoryMap.get(productId);
                        const quantity = line.invoiced_quantity || 0;
                        productData.sales_quantity += quantity;
                        productData.sales_value += (line.item_totals ? line.item_totals.total : line.total) || 0;
                        productData.final_stock -= quantity;
                        
                        // Calcular ganancia (venta - costo)
                        const costValue = quantity * productData.cost;
                        productData.profit += ((line.item_totals ? line.item_totals.total : line.total) || 0) - costValue;
                        
                        console.log(`Producto vendido: ${productData.product_name}, cantidad: ${quantity}, stock final: ${productData.final_stock}`);
                    }
                }
                
                // Ignoramos completamente las recetas según lo solicitado
                // No se procesa line.recipe
            }
            
            // 12. Procesar las compras
            for (const line of purchaseLines) {
                if (line.item_id) {
                    const productId = line.item_id.toString();
                    if (inventoryMap.has(productId)) {
                        const productData = inventoryMap.get(productId);
                        const quantity = line.invoiced_quantity || 0;
                        productData.purchases_quantity += quantity;
                        productData.purchases_value += (line.item_totals ? line.item_totals.total : line.total) || 0;
                        productData.final_stock += quantity;
                        
                        // Registrar en el log para depuración
                        console.log(`Producto comprado: ${productData.product_name}, cantidad comprada: ${quantity}, stock final: ${productData.final_stock}`);
                    }
                }
            }
            
            // 13. Filtrar solo productos con movimientos (ventas o compras)
            const inventoryDetails = Array.from(inventoryMap.values())
                .filter(detail => {
                    // Incluir solo productos que tuvieron ventas, compras o cambio en stock
                    return detail.sales_quantity > 0 || 
                           detail.purchases_quantity > 0 || 
                           detail.initial_stock !== detail.final_stock;
                });
            
            console.log(`Se filtró de ${inventoryMap.size} a ${inventoryDetails.length} productos con movimientos.`);
            
            // 14. Calcular totales para el resumen
            const inventorySummary = {
                initial_value: 0,
                final_value: 0,
                sales_value: 0,
                purchases_value: 0,
                cost_value: 0,
                profit_value: 0
            };
            
            // Calcular totales solo para productos con movimientos
            for (const detail of inventoryDetails) {
                inventorySummary.initial_value += detail.initial_stock * detail.cost;
                inventorySummary.final_value += detail.final_stock * detail.cost;
                inventorySummary.sales_value += detail.sales_value;
                inventorySummary.purchases_value += detail.purchases_value;
                inventorySummary.cost_value += detail.sales_quantity * detail.cost;
                inventorySummary.profit_value += detail.profit;
            }
            
            console.log('Cálculo de inventario completado.');
            return {
                inventory_summary: inventorySummary,
                inventory_details: inventoryDetails
            };
            
        } catch (error) {
            console.error('Error al calcular datos de inventario:', error);
            // No lanzamos el error para no interrumpir el flujo principal
            return {
                inventory_summary: {
                    initial_value: 0,
                    final_value: 0,
                    sales_value: 0,
                    purchases_value: 0,
                    cost_value: 0,
                    profit_value: 0
                },
                inventory_details: []
            };
        }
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
            
            // Calcular datos de inventario
            console.log('Calculando datos de inventario para el cierre total...');
            const inventoryData = await this.calculateInventoryData(company_id);
            console.log('Datos de inventario obtenidos:', {
                'Valor inicial': inventoryData.inventory_summary.initial_value,
                'Valor final': inventoryData.inventory_summary.final_value,
                'Ventas': inventoryData.inventory_summary.sales_value,
                'Compras': inventoryData.inventory_summary.purchases_value,
                'Costo': inventoryData.inventory_summary.cost_value,
                'Ganancia': inventoryData.inventory_summary.profit_value,
                'Productos': inventoryData.inventory_details.length
            });
            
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
                transfer_details, // Agregar los detalles de las transferencias
                inventory_summary: inventoryData.inventory_summary, // Agregar resumen de inventario
                inventory_details: inventoryData.inventory_details // Agregar detalles de inventario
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
                // También invalidar caché de productos ya que el inventario ha cambiado
                await Redis.deletePattern(`${company_id}:pos_products`)
                console.log('Caché de cierres totales y productos invalidado correctamente')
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

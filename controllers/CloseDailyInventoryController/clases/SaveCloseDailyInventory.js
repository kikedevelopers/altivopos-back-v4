const mongoose = require('mongoose')
const { isValidObjectId } = mongoose
const HttpError = require('../../../classes/HttpError')

module.exports = class SaveCloseDailyInventory {
    constructor() {
        this.close_daily_inventory_model = require('../../../database/models/CloseDailyInventory')
        this.product_model = require('../../../database/models/Product')
        this.invoice_model = require('../../../database/models/Invoices')
        this.invoice_line_model = require('../../../database/models/InvoiceLines')
        this.purchase_model = require('../../../database/models/Purchases')
        this.purchase_line_model = require('../../../database/models/PurchaseLine')
        
        // Configurar fechas para filtrar datos del día actual
        this.today = new Date()
        this.today.setHours(0, 0, 0, 0)
        
        this.tomorrow = new Date(this.today)
        this.tomorrow.setDate(this.tomorrow.getDate() + 1)
        
        // Configurar fecha de ayer para obtener el inventario inicial
        this.yesterday = new Date(this.today)
        this.yesterday.setDate(this.yesterday.getDate() - 1)
    }

    /**
     * Calcula los datos de inventario para el cierre diario
     * @param {string} company_id - ID de la compañía
     * @returns {Promise<Object>} - Objeto con los datos de inventario
     */
    async calculateInventoryData(company_id) {
        try {
            
            // 1. Obtener el cierre de inventario más reciente anterior a hoy para tener el inventario inicial
            const previousClose = await this.close_daily_inventory_model.findOne({
                company: company_id,
                date: { $lt: this.today }
            }).sort({ date: -1 }).limit(1);
            
            // 2. Obtener todas las facturas del día
            const invoices = await this.invoice_model.find({
                company: company_id,
                createdAt: { $gte: this.today, $lt: this.tomorrow },
                isArchived: false
            }).select('_id');
            
            const invoiceIds = invoices.map(inv => inv._id);
            
            // 3. Obtener todas las líneas de factura del día
            const invoiceLines = await this.invoice_line_model.find({
                invoice_id: { $in: invoiceIds }
            });
            
            // 4. Obtener todas las compras del día
            const purchases = await this.purchase_model.find({
                company: company_id,
                createdAt: { $gte: this.today, $lt: this.tomorrow },
                isArchived: false
            }).select('_id');
            
            const purchaseIds = purchases.map(p => p._id);
            
            // 5. Obtener todas las líneas de compra del día
            const purchaseLines = await this.purchase_line_model.find({
                invoice_id: { $in: purchaseIds }
            });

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
            // 7. Obtener todos los productos de la compañía para el cálculo del inventario inicial
            const products = await this.product_model.find({
                company: company_id,
                isArchived: false
            }).select('_id name stock cost prices');
            
            // 8. Crear un mapa para almacenar los datos de inventario por producto
            const inventoryMap = new Map();
            
            // 9. Determinar si hay cierre anterior para usar como base
            let previousInventoryTotal = 0;
            let previousProductMap = new Map();
            
            if (previousClose && previousClose.inventory_details && previousClose.inventory_details.length > 0) {
                console.log(`Usando inventario final del cierre anterior (${previousClose.date}) como inventario inicial`);
                
                // Crear un mapa con los datos del cierre anterior para acceso rápido
                for (const detail of previousClose.inventory_details) {
                    previousProductMap.set(detail.product.toString(), {
                        final_stock: detail.final_stock,
                        cost: detail.cost
                    });
                }
                
                // Guardar el total del inventario final anterior
                previousInventoryTotal = previousClose.final_inventory;
            }
            
            // 10. Inicializar el mapa con todos los productos
            for (const product of products) {
                const productId = product._id.toString();
                const previousData = previousProductMap.get(productId);
                
                // Si el producto existía en el cierre anterior, usar ese stock como inicial
                // Si no, usar el stock actual pero marcar como nuevo producto
                const initialStock = previousData ? previousData.final_stock : product.stock;
                const productCost = product.cost; // Usar el costo actual del producto
                
                inventoryMap.set(productId, {
                    product: product._id,
                    product_name: product.name,
                    initial_stock: initialStock,
                    final_stock: initialStock, // Inicializar el stock final con el inicial
                    sales_quantity: 0,
                    purchases_quantity: 0,
                    cost: productCost,
                    sales_value: 0,
                    purchases_value: 0,
                    profit: 0,
                    is_new_product: previousData ? false : true
                });
            }
            
            // 11. Procesar las ventas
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
                        
                    }
                }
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
                        
                    }
                }
            }
            
            // 13. Filtrar solo productos con movimientos o que tengan stock
            const inventoryDetails = Array.from(inventoryMap.values())
                .filter(detail => {
                    return detail.sales_quantity > 0 || 
                           detail.purchases_quantity > 0 || 
                           detail.initial_stock !== detail.final_stock ||
                           detail.initial_stock > 0;
                });
            
            // 14. Calcular totales para el resumen
            let initialInventory = 0;
            let finalInventory = 0;
            let salesTotal = 0;
            let costTotal = 0;
            let profitTotal = 0;
            let purchasesTotal = 0;
            
            // Si tenemos un cierre anterior, usar su valor final como nuestro inicial
            if (previousClose && previousInventoryTotal > 0) {
                initialInventory = previousInventoryTotal;
            } else {
                // Si no hay cierre anterior, calcular el inicial basado en los productos
                for (const detail of inventoryDetails) {
                    initialInventory += detail.initial_stock * detail.cost;
                }
            }
            
            // Calcular el resto de los totales normalmente
            for (const detail of inventoryDetails) {
                finalInventory += detail.final_stock * detail.cost;
                salesTotal += detail.sales_value;
                costTotal += detail.sales_quantity * detail.cost;
                profitTotal += detail.profit;
                purchasesTotal += detail.purchases_value;
            }
            
            return {
                initial_inventory: initialInventory,
                final_inventory: finalInventory,
                sales_total: salesTotal,
                cost_total: costTotal,
                profit_total: profitTotal,
                purchases_total: purchasesTotal,
                returns_total: 0, // No implementado aún
                inventory_details: inventoryDetails
            };
            
        } catch (error) {
            console.error('Error al calcular datos de inventario:', error);
            throw new HttpError(500, 'Error al calcular datos de inventario: ' + error.message);
        }
    }

    /**
     * Ejecuta el proceso de guardar un cierre diario de inventario
     * @param {Object} params - Parámetros para el cierre
     * @param {string} params.company_id - ID de la compañía
     * @param {string} params.user_id - ID del usuario que realiza el cierre (puede ser null si es automático)
     * @param {string} params.user_name - Nombre del usuario o sistema que realiza el cierre
     * @returns {Promise<Object>} - Objeto con el resultado del cierre
     */
    async exec(params) {
        try {
            const { company_id, user_id, user_name } = params
            
            if (!company_id || !isValidObjectId(company_id)) {
                throw new HttpError(400, 'ID de compañía inválido')
            }
            
            // Verificar si ya existe un cierre para el día actual
            const existingClose = await this.close_daily_inventory_model.findOne({
                company: company_id,
                date: { $gte: this.today, $lt: this.tomorrow }
            })
            
            if (existingClose) {
                throw new HttpError(400, 'Ya existe un cierre de inventario para el día actual')
            }
            
            // Calcular datos de inventario
            const inventoryData = await this.calculateInventoryData(company_id)
            
            // Crear el objeto de cierre
            const closeData = {
                company: company_id,
                date: new Date(),
                status: 'closed',
                created_by: {
                    _id: user_id || '000000000000000000000000',
                    name: user_name || 'Sistema Automático'
                },
                initial_inventory: inventoryData.initial_inventory,
                final_inventory: inventoryData.final_inventory,
                sales_total: inventoryData.sales_total,
                cost_total: inventoryData.cost_total,
                profit_total: inventoryData.profit_total,
                purchases_total: inventoryData.purchases_total,
                returns_total: inventoryData.returns_total,
                inventory_details: inventoryData.inventory_details
            }
            
            // Obtener el cierre anterior para verificar consistencia
            const previousCloseForVerification = await this.close_daily_inventory_model.findOne({
                company: company_id,
                date: { $lt: this.today }
            }).sort({ date: -1 }).limit(1);
            
            // Verificar si el inventario inicial coincide con el final del cierre anterior
            if (previousCloseForVerification && Math.abs(previousCloseForVerification.final_inventory - inventoryData.initial_inventory) > 0.01) {
                console.warn(`ADVERTENCIA: El inventario inicial calculado (${inventoryData.initial_inventory}) ` +
                           `no coincide exactamente con el inventario final del cierre anterior (${previousCloseForVerification.final_inventory})`);
                
                // Forzar que el inventario inicial sea exactamente igual al final del cierre anterior
                closeData.initial_inventory = previousCloseForVerification.final_inventory;
            }
            
            // Guardar el cierre en la base de datos
            const newClose = await this.close_daily_inventory_model.create(closeData)
            
            // Invalidar caché de inventario para asegurar datos actualizados
            const Redis = require('../../../classes/Redis')
            await Redis.deletePattern(`${company_id}:inventory_*`)
            
            return newClose
        } catch (error) {
            console.error('Error al guardar cierre diario de inventario:', error)
            if (error instanceof HttpError) {
                throw error;
            } else {
                throw new HttpError(500, 'Error al guardar cierre diario de inventario: ' + error.message);
            }
        }
    }
}

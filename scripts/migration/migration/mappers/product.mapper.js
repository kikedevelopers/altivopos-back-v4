const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Product (V3) → Product (V4)
 * V3: Product tiene business, category (objeto), packaging (objeto), provider, compound, skuCode, barCode
 * V4: Product tiene company, category (ObjectId), packaging (ObjectId), isCompound, skucode, barcode
 */

class ProductMapper {
    /**
     * Transforma un documento de Product V3 a V4
     */
    transform(productDoc) {
        if (!productDoc) return null;

        // Mapear categoría (V3: objeto → V4: ObjectId)
        let category = null;
        if (productDoc.category && productDoc.category._id) {
            category = idMapper.get('Category', productDoc.category._id.toString());
        }

        // Mapear empaque (V3: objeto → V4: ObjectId)
        let packaging = null;
        if (productDoc.packaging && productDoc.packaging._id) {
            packaging = idMapper.get('Packaging', productDoc.packaging._id.toString());
        }

        // Calcular el costo ajustado (si es negativo, agregar 1)
        const adjustedCost = (productDoc.cost || 0) < 0 ? (productDoc.cost || 0) + 1 : (productDoc.cost || 0);
        
        // Transformar precios (V3 → V4: mapear campos)
        // V3: sellPrice, profit, percentageProfit
        // V4: sale_price, profit, percentage
        let prices = [];
        if (productDoc.prices && Array.isArray(productDoc.prices)) {
            prices = productDoc.prices.map(price => {
                const salePrice = Math.max(0, price.sellPrice || 0);
                const rawProfit = price.profit || 0;
                const rawPercentage = price.percentageProfit || 0;
                
                // Asegurar que profit y percentage sean >= 0 (requerido por el modelo V4)
                let profit = Math.max(0, rawProfit);
                let percentage = Math.max(0, rawPercentage);
                
                // Si el profit original era negativo, recalcular basado en sale_price - adjustedCost
                if (rawProfit < 0) {
                    profit = Math.max(0, salePrice - adjustedCost);
                    
                    // Recalcular percentage si sale_price > 0
                    if (salePrice > 0) {
                        percentage = Math.min(100, Math.max(0, (profit / salePrice) * 100));
                    } else {
                        percentage = 0;
                    }
                }
                
                return {
                    sale_price: salePrice,
                    profit: profit,
                    percentage: percentage
                };
            });
        }

        // Si no hay precios, crear uno por defecto
        if (prices.length === 0) {
            prices = [{
                sale_price: Math.max(adjustedCost, 0),
                profit: 0,
                percentage: 0
            }];
        }

        // Transformar imágenes (V3: [String] → V4: [{ _id, url, thumbnail, order }])
        let images = [];
        if (productDoc.images && Array.isArray(productDoc.images)) {
            images = productDoc.images.map((url, index) => ({
                url: url,
                thumbnail: url, // V3 no tiene thumbnail separado
                order: index
            }));
        }

        const transformed = {
            _id: productDoc._id,
            company: productDoc.business, // V3: business → V4: company
            name: (productDoc.name || '').trim(), // ✅ Limpiar espacios al inicio y final
            description: '', // V3 no tiene description
            
            // Stock (V3: stock Number → V4: stock Number) - el stock puede ser negativo
            stock: productDoc.stock || 0,
            min_stock: Math.max(0, productDoc.lowStockAlert || 0), // V3: lowStockAlert → V4: min_stock
            
            // Códigos (V3: skuCode → V4: skucode)
            skucode: productDoc.skuCode || '',
            
            // Precios y costo (usar el costo ajustado)
            cost: adjustedCost,
            prices: prices, // ✅ Usar el array transformado
            
            // Recetas (V3 no tiene recipes, inicializar vacío)
            recipes: [],
            variant_recipes: [],
            
            // Tipo de producto (V3: compound → V4: isCompound)
            isCompound: productDoc.compound || false,
            
            // Referencias mapeadas
            category: category,
            packaging: packaging,
            
            // Consecutivo
            consecutive: productDoc.consecutive || 1,
            
            // Imágenes transformadas
            images: images,
            
            // Auditoría
            isArchived: productDoc.isArchived || false,
            createdAt: productDoc.createdAt || new Date(),
            updatedAt: new Date()
        };

        // ✅ Solo incluir barcode si tiene un valor no vacío
        if (productDoc.barCode && productDoc.barCode.trim() !== '') {
            transformed.barcode = productDoc.barCode;
        }

        return transformed;
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del producto es requerido');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (transformedDoc.cost === undefined || transformedDoc.cost < 0) {
            errors.push('El costo no puede ser negativo');
        }

        if (!transformedDoc.prices || transformedDoc.prices.length === 0) {
            errors.push('El producto debe tener al menos un precio');
        }

        if (!transformedDoc.consecutive || transformedDoc.consecutive < 1) {
            errors.push('El consecutivo es requerido y debe ser mayor a 0');
        }

        if (transformedDoc.min_stock === undefined || transformedDoc.min_stock < 0) {
            errors.push('El stock mínimo no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new ProductMapper();
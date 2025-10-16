const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Purchases (V3) → Purchases + PurchaseLine (V4)
 */

class PurchaseMapper {
    /**
     * Transforma un documento de Purchases V3 a Purchases V4
     */
    transformPurchase(purchaseDoc) {
        if (!purchaseDoc) return null;

        // Mapear proveedor si existe
        let provider = null;
        if (purchaseDoc.provider) {
            provider = idMapper.get('Provider', purchaseDoc.provider.toString());
        }

        return {
            _id: purchaseDoc._id,
            company: purchaseDoc.company,
            
            // Información del proveedor
            provider: provider,
            
            // Fechas
            purchase_date: purchaseDoc.purchase_date || new Date(),
            invoice_date: purchaseDoc.invoice_date || null,
            due_date: purchaseDoc.due_date || null,
            
            // Número de factura
            invoice_number: purchaseDoc.invoice_number || '',
            
            // Totales
            subtotal: purchaseDoc.subtotal || 0,
            tax: purchaseDoc.tax || 0,
            discount: purchaseDoc.discount || 0,
            freight: purchaseDoc.freight || 0,
            total: purchaseDoc.total || 0,
            
            // Información de pago
            payment_method: purchaseDoc.payment_method || 'cash',
            payment_status: purchaseDoc.payment_status || 'pending',
            balance: purchaseDoc.balance || purchaseDoc.total || 0,
            
            // Crédito
            is_credit: purchaseDoc.is_credit || false,
            
            // Observaciones
            notes: purchaseDoc.notes || '',
            
            // Campos de auditoría
            created_by: purchaseDoc.created_by || null,
            isArchived: purchaseDoc.isArchived || false,
            createdAt: purchaseDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Transforma los items de una compra a PurchaseLines
     */
    transformPurchaseLines(purchaseDoc) {
        if (!purchaseDoc || !purchaseDoc.items || purchaseDoc.items.length === 0) {
            return [];
        }

        const purchaseLines = [];

        for (const item of purchaseDoc.items) {
            // Mapear producto si existe
            let product = null;
            if (item.product) {
                product = idMapper.get('Product', item.product.toString());
            }

            const purchaseLine = {
                _id: new mongoose.Types.ObjectId(),
                company: purchaseDoc.company,
                purchase: purchaseDoc._id, // Referencia a la compra
                
                // Información del producto
                product: product,
                product_name: item.product_name || item.name || '',
                
                // Cantidades y precios
                quantity: item.quantity || 0,
                invoiced_quantity: item.invoiced_quantity || item.quantity || 0,
                unit_cost: item.unit_cost || item.cost || 0,
                subtotal: item.subtotal || (item.quantity * item.unit_cost) || 0,
                
                // IVA
                iva: {
                    percentage: item.tax_percentage || 0,
                    base_amount: item.subtotal || 0,
                    amount: item.tax_amount || 0
                },
                
                // Total
                total: item.total || item.subtotal || 0,
                
                // Totales agregados
                item_totals: {
                    subtotal: item.subtotal || 0,
                    iva: item.tax_amount || 0,
                    total: item.total || 0
                },
                
                // Campos de auditoría
                created_by: purchaseDoc.created_by || null,
                isArchived: false,
                createdAt: purchaseDoc.createdAt || new Date(),
                updatedAt: new Date()
            };

            purchaseLines.push(purchaseLine);
        }

        return purchaseLines;
    }

    /**
     * Valida que la compra transformada sea válida
     */
    validatePurchase(transformedDoc) {
        const errors = [];

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.provider) {
            errors.push('El proveedor es requerido');
        }

        if (!transformedDoc.total || transformedDoc.total <= 0) {
            errors.push('El total debe ser mayor a 0');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Valida que las líneas de compra sean válidas
     */
    validatePurchaseLines(purchaseLines) {
        const errors = [];

        if (!purchaseLines || purchaseLines.length === 0) {
            errors.push('La compra debe tener al menos un item');
        }

        for (let i = 0; i < purchaseLines.length; i++) {
            const line = purchaseLines[i];
            
            if (!line.product_name) {
                errors.push(`Línea ${i + 1}: El nombre del producto es requerido`);
            }

            if (!line.quantity || line.quantity <= 0) {
                errors.push(`Línea ${i + 1}: La cantidad debe ser mayor a 0`);
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PurchaseMapper();
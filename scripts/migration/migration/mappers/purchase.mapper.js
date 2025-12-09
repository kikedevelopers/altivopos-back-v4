const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Purchases + HistoryPurchasedProducts (V3) → Purchase + PurchaseLine (V4)
 * V3: Purchases tiene business, provider (objeto), typePayment, user (objeto), haulier (objeto)
 * V4: Purchase tiene company, provider (ObjectId), method_payment, created_by (objeto), freight_information
 */

class PurchaseMapper {
    /**
     * Transforma un documento de Purchases V3 a Purchase V4
     * @param {Object} purchaseDoc - Documento de compra de V3
     * @param {Array} items - Items de HistoryPurchasedProducts de V3
     */
    transformPurchase(purchaseDoc, items = []) {
        if (!purchaseDoc) return null;

        // Mapear proveedor (V3: objeto → V4: ObjectId)
        let provider = null;
        if (purchaseDoc.provider && purchaseDoc.provider._id) {
            provider = idMapper.get('Provider', purchaseDoc.provider._id.toString());
        }

        // Transformar usuario (V3: user → V4: created_by)
        let created_by = null;
        if (purchaseDoc.user && purchaseDoc.user._id) {
            created_by = {
                _id: purchaseDoc.user._id,
                name: `${purchaseDoc.user.name || ''} ${purchaseDoc.user.lastName || ''}`.trim()
            };
        }

        // Transformar método de pago (V3: typePayment → V4: method_payment)
        let method_payment = 'cash';
        if (purchaseDoc.typePayment === 'credit') method_payment = 'credit';
        else if (purchaseDoc.typePayment === 'advance') method_payment = 'advance';
        else if (purchaseDoc.typePayment === 'partial') method_payment = 'cash'; // partial → cash

        // Transformar información de crédito
        let credit_information = null;
        if (method_payment === 'credit' && purchaseDoc.dueDate) {
            credit_information = {
                expiration_date: purchaseDoc.dueDate
            };
        }

        // Transformar información de flete (V3: haulier + freight → V4: freight_information)
        let freight_information = null;
        if (purchaseDoc.haulier && purchaseDoc.haulier._id) {
            const haulierId = idMapper.get('Hauliers', purchaseDoc.haulier._id.toString());
            freight_information = {
                _id: haulierId || purchaseDoc.haulier._id,
                name: purchaseDoc.haulier.name || '',
                freight: purchaseDoc.freight || 0
            };
        } else if (purchaseDoc.freight && purchaseDoc.freight > 0) {
            freight_information = {
                _id: null,
                name: 'Flete',
                freight: purchaseDoc.freight
            };
        }

        // Calcular información de impuestos
        const tax_information = {
            rete_fuente: {
                percentage: 0,
                base_amount: purchaseDoc.subTotal || 0,
                amount: purchaseDoc.reteFuente || 0
            },
            iva: []
        };

        // Calcular IVA total de los items
        if (items && items.length > 0) {
            const ivaMap = new Map();
            items.forEach(item => {
                // Verificar que exista el campo tax y que tenga un valor numérico
                const ivaPercentage = (item.tax && typeof item.tax.tax === 'number') ? item.tax.tax : 0;
                
                if (ivaPercentage > 0) {
                    const unitCost = item.purchaseCost || 0;
                    const quantity = item.quantity || 0;
                    const baseAmount = unitCost * quantity; // Subtotal total
                    const amount = (baseAmount * ivaPercentage) / 100; // IVA total
                    
                    if (ivaMap.has(ivaPercentage)) {
                        const existing = ivaMap.get(ivaPercentage);
                        existing.base_amount += baseAmount;
                        existing.amount += amount;
                    } else {
                        ivaMap.set(ivaPercentage, {
                            percentage: ivaPercentage,
                            base_amount: baseAmount,
                            amount
                        });
                    }
                }
            });
            
            tax_information.iva = Array.from(ivaMap.values());
        }

        return {
            _id: purchaseDoc._id,
            company: purchaseDoc.business, // V3: business → V4: company
            
            // Proveedor (V3: objeto → V4: ObjectId)
            provider: provider,
            
            // Método de pago (V3: typePayment → V4: method_payment)
            method_payment: method_payment,
            
            // Fechas (V3: billingDate, dateReceived, dueDate → V4: billing_date, date_received, credit_information)
            billing_date: purchaseDoc.billingDate || new Date(),
            date_received: purchaseDoc.dateReceived || new Date(),
            credit_information: credit_information,
            
            // Quién recibe (V3: whoReceives → V4: who_receives)
            who_receives: purchaseDoc.whoReceives || '',
            
            // Número de factura
            invoice_number: purchaseDoc.invoiceNumber || '',
            
            // Consecutivo
            consecutive: purchaseDoc.consecutive || 1,
            
            // Totales (V3: subTotal, tax, reteFuente, total → V4: sub_total, tax_information, total)
            sub_total: purchaseDoc.subTotal || 0,
            tax_information: tax_information,
            total: purchaseDoc.total || 0,
            
            // Información de flete
            freight_information: freight_information,
            
            // Referencias (se llenarán después de crear las líneas)
            purchase_lines: [],
            purchase_payments: [],
            
            // Usuario creador (V3: user → V4: created_by)
            created_by: created_by,
            
            // Auditoría
            isArchived: purchaseDoc.isArchived || false,
            createdAt: purchaseDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Transforma los items de HistoryPurchasedProducts V3 a PurchaseLine V4
     * @param {Object} purchaseDoc - Documento de compra de V3
     * @param {Array} items - Items de HistoryPurchasedProducts de V3
     * 
     * IMPORTANTE: En V3, purchaseCost es el costo UNITARIO del producto
     * En V4:
     * - subtotal: costo unitario (sin IVA)
     * - iva: información del IVA unitario
     * - total: costo unitario + IVA unitario
     * - item_totals: totales agregados (subtotal * cantidad)
     */
    transformPurchaseLines(purchaseDoc, items = []) {
        if (!items || items.length === 0) {
            return [];
        }

        const purchaseLines = [];

        for (const item of items) {
            // Mapear producto (V3: productId → V4: item_id)
            let item_id = null;
            if (item.productId) {
                item_id = idMapper.get('Product', item.productId.toString());
            }

            // Mapear empaque (V3: packaging objeto → V4: packaging objeto)
            let packaging = null;
            if (item.packaging && item.packaging._id) {
                const packagingId = idMapper.get('Packaging', item.packaging._id.toString());
                packaging = {
                    _id: packagingId || item.packaging._id,
                    name: item.packaging.name || ''
                };
            }

            // En V3, purchaseCost es el costo UNITARIO
            const unitCost = item.purchaseCost || 0;
            const quantity = item.quantity || 0;
            
            // Obtener porcentaje de IVA (puede no existir en V3)
            const ivaPercentage = (item.tax && typeof item.tax.tax === 'number') ? item.tax.tax : 0;
            
            // Calcular IVA unitario
            const unitIvaAmount = (unitCost * ivaPercentage) / 100;
            
            // Calcular total unitario
            const unitTotal = unitCost + unitIvaAmount;
            
            // Calcular totales agregados (unitario * cantidad)
            const totalSubtotal = unitCost * quantity;
            const totalIvaAmount = unitIvaAmount * quantity;
            const totalAmount = unitTotal * quantity;

            const purchaseLine = {
                invoice_id: purchaseDoc._id, // Referencia a la compra
                item_id: item_id,
                packaging: packaging,
                name: item.name || '',
                
                // Subtotal UNITARIO (costo sin IVA por unidad)
                subtotal: unitCost,
                
                // IVA UNITARIO
                iva: {
                    percentage: ivaPercentage,
                    base_amount: totalSubtotal, // Base para el cálculo del IVA total
                    amount: totalIvaAmount // Monto total de IVA
                },
                
                // Total UNITARIO (costo + IVA por unidad)
                total: unitTotal,
                
                // Cantidad facturada
                invoiced_quantity: quantity,
                
                // Totales AGREGADOS (subtotal * cantidad)
                item_totals: {
                    subtotal: totalSubtotal,
                    iva: totalIvaAmount,
                    total: totalAmount
                },
                
                // Empresa
                company: purchaseDoc.business,
                
                // Timestamps
                createdAt: item.createdAt || purchaseDoc.createdAt || new Date(),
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

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        if (!transformedDoc.total || transformedDoc.total <= 0) {
            errors.push('El total debe ser mayor a 0');
        }

        if (!transformedDoc.consecutive || transformedDoc.consecutive < 1) {
            errors.push('El consecutivo es requerido');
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
            
            if (!line.name) {
                errors.push(`Línea ${i + 1}: El nombre del producto es requerido`);
            }

            if (!line.invoiced_quantity || line.invoiced_quantity <= 0) {
                errors.push(`Línea ${i + 1}: La cantidad debe ser mayor a 0`);
            }

            if (!line.item_id) {
               // errors.push(`Línea ${i + 1}: El producto es requerido`);
            }

            if (!line.packaging || !line.packaging._id) {
                errors.push(`Línea ${i + 1}: El empaque es requerido`);
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new PurchaseMapper();
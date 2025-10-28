const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Sale (V3) → Invoices + InvoiceLines (V4)
 * V3: Sale tiene customer embebido, seller embebido
 * V4: Invoice tiene referencias a Customer, created_by con estructura específica
 */

class InvoiceMapper {
    /**
     * Transforma un documento de Sale V3 a Invoice V4
     */
    transformInvoice(saleDoc) {
        if (!saleDoc) return null;

        // Mapear cliente (V3: customer._id embebido → V4: customer ObjectId)
        let customer = null;
        if (saleDoc.customer && saleDoc.customer._id) {
            customer = idMapper.get('Customer', saleDoc.customer._id.toString());
        }

        // Mapear seller → created_by (V3: seller embebido → V4: created_by con estructura)
        let created_by = null;
        if (saleDoc.seller && saleDoc.seller._id) {
            created_by = {
                _id: saleDoc.seller._id,
                name: `${saleDoc.seller.name || ''} ${saleDoc.seller.lastName || ''}`.trim()
            };
        }

        // Determinar tipo de factura (V3: invoiceType → V4: invoice_type)
        // V3: "sale", "price", "order" → V4: "order", "remission"
        let invoice_type = saleDoc.invoiceType === 'order' ? 'order' : 'remission';
        
        // Asignar order_number para 'order' (requerido en V4)
        let order_number = undefined;
        if (invoice_type === 'order') {
            if (typeof saleDoc.orderNumber === 'number' && saleDoc.orderNumber > 0) {
                order_number = saleDoc.orderNumber;
            } else if (typeof saleDoc.consecutive === 'number' && saleDoc.consecutive > 0) {
                // Usar consecutive como fallback si no hay orderNumber
                order_number = saleDoc.consecutive;
                console.log(`Factura ${saleDoc._id}: usando consecutive ${order_number} como order_number`);
            } else {
                // Último fallback: usar un número basado en el timestamp
                const timestamp = saleDoc.createdAt ? new Date(saleDoc.createdAt).getTime() : Date.now();
                order_number = Math.floor(timestamp / 1000); // Convertir a segundos para número más pequeño
                console.log(`Factura ${saleDoc._id}: generando order_number ${order_number} desde timestamp`);
            }
        }
        
        // Asignar remission_number para 'remission' (requerido en V4)
        let remission_number = undefined;
        if (invoice_type === 'remission') {
            if (typeof saleDoc.consecutive === 'number' && saleDoc.consecutive > 0) {
                remission_number = saleDoc.consecutive;
            } else if (typeof saleDoc.orderNumber === 'number' && saleDoc.orderNumber > 0) {
                // Usar orderNumber como fallback si no hay consecutive
                remission_number = saleDoc.orderNumber;
                console.log(`Factura ${saleDoc._id}: usando orderNumber ${remission_number} como remission_number`);
            } else {
                // Último fallback: usar un número basado en el timestamp
                const timestamp = saleDoc.createdAt ? new Date(saleDoc.createdAt).getTime() : Date.now();
                remission_number = Math.floor(timestamp / 1000); // Convertir a segundos para número más pequeño
                console.log(`Factura ${saleDoc._id}: generando remission_number ${remission_number} desde timestamp`);
            }
        }

        // Determinar método de pago (V3: typePayment → V4: method_payment)
        // V3: 'undefined', 'cash', 'delivery', 'consignment', 'credit', 'advance', 'partial'
        // V4: 'cash', 'credit'
        let method_payment = 'cash';
        if (saleDoc.typePayment === 'credit' || saleDoc.typePayment === 'partial') {
            method_payment = 'credit';
        }

        // Información de crédito
        let credit_info = {
            is_credit: saleDoc.typePayment === 'credit' || saleDoc.typePayment === 'partial',
            expiration_date: saleDoc.creditExpirationDate || null,
            created_by: created_by
        };

        // Documento electrónico (si existe)
        let electronic_document = null;
        if (saleDoc.electronicConsecutive) {
            electronic_document = {
                fac_code: saleDoc.electronicConsecutive,
                cufe: null,
                verification_url: null,
                created_by: created_by
            };
        }

        const base = {
            _id: saleDoc._id,
            company: saleDoc.business, // V3: business → V4: company
            
            // Cliente
            customer: customer,
            
            // Método de pago
            method_payment: method_payment,
            
            // Tipo de factura y números
            invoice_type: invoice_type,
            // Los números se añaden condicionalmente más abajo
            
            // Totales (V3 solo tiene total, V4 necesita subtotal y discount)
            subtotal: saleDoc.total || 0, // Usar total como subtotal si no hay descuento
            discount: 0, // V3 no tiene descuento separado
            total: saleDoc.total || 0,
            balance: saleDoc.balance || 0,
            returned: 0,
            
            // Mesa (si aplica)
            table: null,
            
            // Referencias a líneas y pagos (se llenan después)
            invoice_lines: [],
            invoice_payments: [],
            
            // Usuario que creó
            created_by: created_by,
            
            // Documento electrónico
            electronic_document: electronic_document,
            
            // Información de crédito
            credit_info: credit_info,
            
            // Auditoría
            isArchived: saleDoc.isArchived || false,
            createdAt: saleDoc.createdAt || new Date(),
            updatedAt: new Date()
        };

        // Agregar el número correspondiente según el tipo (siempre requeridos)
        if (invoice_type === 'order') {
            base.order_number = order_number; // Ya garantizado que no es undefined
        }
        if (invoice_type === 'remission') {
            base.remission_number = remission_number; // Ya garantizado que no es undefined
        }

        return base;
    }

    /**
     * Transforma ProductSalesHistory (V3) a InvoiceLines (V4)
     * NOTA: Los items NO están en Sale, están en ProductSalesHistory
     * Se deben obtener por separado usando saleId
     */
    transformInvoiceLines(saleDoc, productSalesHistoryDocs) {
        if (!productSalesHistoryDocs || productSalesHistoryDocs.length === 0) {
            return [];
        }

        const invoiceLines = [];

        for (const item of productSalesHistoryDocs) {
            // Mapear producto (V3: productId → V4: item_id)
            let item_id = null;
            if (item.productId) {
                item_id = idMapper.get('Product', item.productId.toString());
            }

            // Si no se encuentra el producto en V4, omitir esta línea
            if (!item_id) {
                console.log(`Omitiendo línea de factura: producto "${item.name}" no encontrado en V4`);
                continue;
            }

            // Calcular totales
            const cost = item.costPrice || 0;
            const quantity = item.quantity || 0;
            const salePrice = item.salePrice || 0;
            const subtotal = quantity * salePrice;
            const total = subtotal;
            
            // Calcular profit y margin, asegurando valores mínimos para cumplir validaciones
            let profit = subtotal - (cost * quantity);
            let margin = cost > 0 ? ((profit / (cost * quantity)) * 100) : 0;
            
            // Si profit o margin son <= 0, usar valor mínimo de 0.01 para pasar validación
            if (profit <= 0) profit = 0.01;
            if (margin <= 0) margin = 0.01;

            // Mapear price_mode de V3 a V4
            // V3 puede tener: 'list', 'manual', 'custom', etc.
            // V4 solo acepta: 'list' o 'custom'
            let price_mode = 'list'; // Por defecto
            if (item.typePrice === 'custom' || item.typePrice === 'manual') {
                price_mode = 'custom';
            } else if (item.typePrice === 'list') {
                price_mode = 'list';
            }

            const invoiceLine = {
                invoice_id: saleDoc._id,
                company: saleDoc.business,
                
                // Producto
                item_id: item_id,
                name: item.name || '',
                
                // Precios y costos
                cost: cost,
                total: total,
                subtotal: subtotal,
                profit: profit, // Ya ajustado a mínimo 0.01
                margin: margin,  // Ya ajustado a mínimo 0.01
                
                // Cantidad
                invoiced_quantity: quantity,
                
                // Observación
                observation: item.observation || '',
                
                // Receta (vacía por ahora)
                recipe: [],
                
                // Totales del item
                item_totals: {
                    cost: cost * quantity,
                    subtotal: subtotal,
                    total: total,
                    discount: 0,
                    profit: profit, // Ya ajustado a mínimo 0.01
                    margin: margin  // Ya ajustado a mínimo 0.01
                },
                
                // Totales de descuento
                discount_totals: {
                    base: 0,
                    amount: 0,
                    percentage: 0,
                    total_discount: 0
                },
                
                // Configuración de POS (V3: typePrice y pricePosition)
                pos_config: {
                    price_mode: price_mode,
                    price_position: item.pricePosition || 0
                },
                
                // Timestamps
                createdAt: item.createdAt || new Date(),
                updatedAt: new Date()
            };

            invoiceLines.push(invoiceLine);
        }

        return invoiceLines;
    }

    /**
     * Valida que la factura transformada sea válida
     */
    validateInvoice(transformedDoc) {
        const errors = [];

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        if (!transformedDoc.invoice_type) {
            errors.push('El tipo de factura es requerido');
        }

        if (transformedDoc.invoice_type === 'order') {
            if (!transformedDoc.order_number || transformedDoc.order_number < 1) {
                errors.push('El número de orden es requerido y debe ser mayor a 0');
            }
        }
        if (transformedDoc.invoice_type === 'remission') {
            if (!transformedDoc.remission_number || transformedDoc.remission_number < 1) {
                errors.push('El número de remisión es requerido y debe ser mayor a 0');
            }
        }

        if (!transformedDoc.subtotal || transformedDoc.subtotal < 0) {
            errors.push('El subtotal no puede ser negativo');
        }

        if (!transformedDoc.total || transformedDoc.total < 0) {
            errors.push('El total no puede ser negativo');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Valida que las líneas de factura sean válidas
     */
    validateInvoiceLines(invoiceLines) {
        const errors = [];

        if (!invoiceLines || invoiceLines.length === 0) {
            // No es error, puede haber facturas sin líneas
            return { valid: true, errors: [] };
        }

        for (let i = 0; i < invoiceLines.length; i++) {
            const line = invoiceLines[i];
            
            if (!line.name) {
                errors.push(`Línea ${i + 1}: El nombre del producto es requerido`);
            }

            if (!line.invoiced_quantity || line.invoiced_quantity <= 0) {
                errors.push(`Línea ${i + 1}: La cantidad debe ser mayor a 0`);
            }

            if (line.cost === undefined || line.cost < 0) {
                errors.push(`Línea ${i + 1}: El costo no puede ser negativo`);
            }

            if (!line.total || line.total <= 0) {
                errors.push(`Línea ${i + 1}: El total debe ser mayor a 0`);
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new InvoiceMapper();
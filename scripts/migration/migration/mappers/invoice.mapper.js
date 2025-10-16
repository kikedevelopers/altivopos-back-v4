const mongoose = require('mongoose');
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Sale (V3) → Invoices + InvoiceLines (V4)
 * Esta es la transformación más compleja porque separa items embebidos
 */

class InvoiceMapper {
    /**
     * Transforma un documento de Sale V3 a Invoice V4
     */
    transformInvoice(saleDoc) {
        if (!saleDoc) return null;

        // Mapear cliente si existe
        let customer = null;
        if (saleDoc.customer) {
            customer = idMapper.get('Customer', saleDoc.customer.toString());
        }

        return {
            _id: saleDoc._id,
            company: saleDoc.company,
            
            // Información del cliente
            customer: customer,
            
            // Totales
            subtotal: saleDoc.subtotal || 0,
            tax: saleDoc.tax || 0,
            discount: saleDoc.discount || 0,
            total: saleDoc.total || 0,
            
            // Información de pago
            payment_method: saleDoc.payment_method || 'cash',
            payment_status: saleDoc.payment_status || 'paid',
            balance: saleDoc.balance || 0,
            
            // Crédito
            is_credit: saleDoc.is_credit || false,
            credit_due_date: saleDoc.credit_due_date || null,
            
            // Consecutivo
            consecutive: saleDoc.consecutive || null,
            
            // Tipo de documento
            document_type: 'sale', // En V4 se especifica el tipo
            
            // Observaciones
            notes: saleDoc.notes || '',
            
            // Campos de auditoría
            created_by: saleDoc.created_by || null,
            isArchived: saleDoc.isArchived || false,
            createdAt: saleDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Transforma los items de una venta a InvoiceLines
     */
    transformInvoiceLines(saleDoc) {
        if (!saleDoc || !saleDoc.items || saleDoc.items.length === 0) {
            return [];
        }

        const invoiceLines = [];

        for (const item of saleDoc.items) {
            // Mapear producto si existe
            let product = null;
            if (item.product) {
                product = idMapper.get('Product', item.product.toString());
            }

            const invoiceLine = {
                _id: new mongoose.Types.ObjectId(),
                company: saleDoc.company,
                invoice: saleDoc._id, // Referencia a la factura
                
                // Información del producto
                product: product,
                product_name: item.product_name || item.name || '',
                
                // Cantidades y precios
                quantity: item.quantity || 0,
                unit_price: item.unit_price || item.price || 0,
                subtotal: item.subtotal || (item.quantity * item.unit_price) || 0,
                
                // IVA
                tax_percentage: item.tax_percentage || 0,
                tax_amount: item.tax_amount || 0,
                
                // Descuento
                discount_percentage: item.discount_percentage || 0,
                discount_amount: item.discount_amount || 0,
                
                // Total
                total: item.total || item.subtotal || 0,
                
                // Observaciones
                notes: item.notes || '',
                
                // Campos de auditoría
                created_by: saleDoc.created_by || null,
                isArchived: false,
                createdAt: saleDoc.createdAt || new Date(),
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

        if (!transformedDoc.total || transformedDoc.total <= 0) {
            errors.push('El total debe ser mayor a 0');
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
            errors.push('La factura debe tener al menos un item');
        }

        for (let i = 0; i < invoiceLines.length; i++) {
            const line = invoiceLines[i];
            
            if (!line.product_name) {
                errors.push(`Línea ${i + 1}: El nombre del producto es requerido`);
            }

            if (!line.quantity || line.quantity <= 0) {
                errors.push(`Línea ${i + 1}: La cantidad debe ser mayor a 0`);
            }

            if (!line.unit_price || line.unit_price < 0) {
                errors.push(`Línea ${i + 1}: El precio unitario no puede ser negativo`);
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new InvoiceMapper();
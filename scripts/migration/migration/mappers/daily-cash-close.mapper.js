const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar ClosingOfTheDay (V3) → DailyCashClose (V4)
 * V3: ClosingOfTheDay tiene estructura anidada con saleOfTheDay, cashCollections, cashOutflows
 * V4: DailyCashClose tiene transactions[] con categorías y totales calculados
 * 
 * NOTA: Las estructuras son MUY diferentes, se hace un mapeo aproximado
 */

class DailyCashCloseMapper {
    /**
     * Transforma un documento de ClosingOfTheDay V3 a DailyCashClose V4
     */
    transform(closeDoc) {
        if (!closeDoc) return null;

        // Transformar usuario (V3: user → V4: created_by)
        let created_by = null;
        if (closeDoc.user && closeDoc.user._id) {
            created_by = {
                _id: closeDoc.user._id,
                name: `${closeDoc.user.name || ''} ${closeDoc.user.lastName || ''}`.trim()
            };
        }

        // Construir transactions array desde la estructura V3
        const transactions = [];

        // 1. Ventas en efectivo del día
        if (closeDoc.saleOfTheDay && closeDoc.saleOfTheDay.cashOfTheDay) {
            transactions.push({
                closure_of: 'cash_sales',
                total: closeDoc.saleOfTheDay.cashOfTheDay.amount || 0,
                items: this._transformResults(closeDoc.saleOfTheDay.cashOfTheDay.results || [])
            });
        }

        // 2. Ventas a crédito del día
        if (closeDoc.saleOfTheDay && closeDoc.saleOfTheDay.creditOfTheDay) {
            transactions.push({
                closure_of: 'credit_sales',
                total: closeDoc.saleOfTheDay.creditOfTheDay.amount || 0,
                items: this._transformResults(closeDoc.saleOfTheDay.creditOfTheDay.results || [])
            });
        }

        // 3. Consignaciones a bancos (ventas en consignación)
        if (closeDoc.saleOfTheDay && closeDoc.saleOfTheDay.dailyConsignmentToBanks) {
            const consignmentTotal = closeDoc.saleOfTheDay.dailyConsignmentToBanks.reduce(
                (sum, c) => sum + (c.amount || 0), 0
            );
            const consignmentItems = closeDoc.saleOfTheDay.dailyConsignmentToBanks.flatMap(
                c => this._transformResults(c.results || [])
            );
            transactions.push({
                closure_of: 'consignment_sales',
                total: consignmentTotal,
                items: consignmentItems
            });
        }

        // 4. Abonos a créditos del día actual
        if (closeDoc.cashCollections && closeDoc.cashCollections.cashOfTheDay) {
            transactions.push({
                closure_of: 'credit_payments',
                total: closeDoc.cashCollections.cashOfTheDay.amount || 0,
                items: this._transformResults(closeDoc.cashCollections.cashOfTheDay.results || [])
            });
        }

        // 5. Abonos a créditos de días anteriores
        if (closeDoc.cashCollections && closeDoc.cashCollections.paymentToCreditsFromPreviousDays) {
            transactions.push({
                closure_of: 'previous_credit_payments',
                total: closeDoc.cashCollections.paymentToCreditsFromPreviousDays.amount || 0,
                items: this._transformResults(closeDoc.cashCollections.paymentToCreditsFromPreviousDays.results || [])
            });
        }

        // 6. Traslados de caja
        if (closeDoc.cashCollections && closeDoc.cashCollections.boxTransfers) {
            transactions.push({
                closure_of: 'cash_transfers',
                total: closeDoc.cashCollections.boxTransfers.amount || 0,
                items: this._transformResults(closeDoc.cashCollections.boxTransfers.results || [])
            });
        }

        // 7. Gastos variables
        if (closeDoc.cashOutflows && closeDoc.cashOutflows.variableExpenses) {
            transactions.push({
                closure_of: 'variable_expenses',
                total: closeDoc.cashOutflows.variableExpenses.amount || 0,
                items: this._transformResults(closeDoc.cashOutflows.variableExpenses.results || [])
            });
        }

        // 8. Pagos a compras (combinar ambos tipos)
        let purchasePaymentsTotal = 0;
        let purchasePaymentsItems = [];
        
        if (closeDoc.cashOutflows && closeDoc.cashOutflows.cashPaymentsOnCreditPurchases) {
            purchasePaymentsTotal += closeDoc.cashOutflows.cashPaymentsOnCreditPurchases.amount || 0;
            purchasePaymentsItems = purchasePaymentsItems.concat(
                this._transformResults(closeDoc.cashOutflows.cashPaymentsOnCreditPurchases.results || [])
            );
        }
        
        if (closeDoc.cashOutflows && closeDoc.cashOutflows.cashPaymentsForPurchases) {
            purchasePaymentsTotal += closeDoc.cashOutflows.cashPaymentsForPurchases.amount || 0;
            purchasePaymentsItems = purchasePaymentsItems.concat(
                this._transformResults(closeDoc.cashOutflows.cashPaymentsForPurchases.results || [])
            );
        }
        
        if (purchasePaymentsTotal > 0) {
            transactions.push({
                closure_of: 'purchase_payments',
                total: purchasePaymentsTotal,
                items: purchasePaymentsItems
            });
        }

        return {
            _id: closeDoc._id,
            company: closeDoc.BusinessID, // V3: BusinessID → V4: company
            
            // Usuario creador (V3: user → V4: created_by)
            created_by: created_by,
            
            // Fecha
            date: closeDoc.createdAt || new Date(),
            
            // Estado (V3 no tiene status, usar 'closed' por defecto)
            status: 'closed',
            
            // Transacciones transformadas
            transactions: transactions,
            
            // Totales (se calcularán automáticamente con el middleware)
            total_cash_sales: 0,
            total_consignment_sales: 0,
            total_credit_sales: 0,
            total_credit_payments: 0,
            total_previous_credit_payments: 0,
            total_purchase_payments: 0,
            total_variable_expenses: 0,
            total_cash_transfers: 0,
            final_cash_balance: 0,
            
            // Notas (V3 no tiene notes)
            notes: '',
            
            // Timestamps
            createdAt: closeDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Transforma el array de results de V3 a items de V4
     */
    _transformResults(results) {
        if (!Array.isArray(results) || results.length === 0) {
            return [];
        }

        return results.map(result => ({
            _id: result._id || result.id || new (require('mongoose')).Types.ObjectId(),
            remission_number: result.remissionNumber || result.remission_number,
            order_number: result.orderNumber || result.order_number,
            invoice_number: result.invoiceNumber || result.invoice_number,
            purchase_number: result.purchaseNumber || result.purchase_number,
            expense_concept: result.concept || result.description,
            total: result.total || result.amount || 0,
            payment_method: result.paymentMethod || result.payment_method,
            payment_channel: result.paymentChannel || result.payment_channel,
            client: result.client || result.clientName,
            supplier: result.supplier || result.supplierName,
            date: result.date || result.createdAt,
            description: result.description || result.note,
            direction: result.direction || 'in'
        }));
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        if (!transformedDoc.date) {
            errors.push('La fecha es requerida');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new DailyCashCloseMapper();
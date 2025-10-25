/**
 * Mapper para transformar FinancialClosure (V3) → TotalDailyCashClose (V4)
 * V3: FinancialClosure tiene campos planos con totales de ventas, compras, gastos
 * V4: TotalDailyCashClose tiene estructura compleja con cierres incluidos, inventario, transferencias
 * 
 * NOTA: Las estructuras son MUY diferentes, se hace un mapeo aproximado
 * V3 no tiene información de usuario creador, cierres incluidos, ni inventario detallado
 */

class TotalDailyCashCloseMapper {
    /**
     * Transforma un documento de FinancialClosure V3 a TotalDailyCashClose V4
     * @param {Object} closureDoc - Documento de cierre financiero de V3
     * @param {Object} defaultUser - Usuario por defecto para created_by (requerido en V4)
     */
    transform(closureDoc, defaultUser = null) {
        if (!closureDoc) return null;

        // V4 requiere created_by
        const created_by = defaultUser ? {
            _id: defaultUser._id,
            name: defaultUser.name || 'Usuario'
        } : null;

        // Calcular totales consolidados desde los campos de V3
        const total_cash_sales = closureDoc.cashSalesPayments || 0;
        const total_consignment_sales = closureDoc.consignmentSalesPayments || 0;
        const total_credit_sales = 0; // V3 no distingue ventas a crédito del día
        const total_credit_payments = 0; // V3 no tiene este campo
        const total_previous_credit_payments = 0; // V3 no tiene este campo
        
        const total_purchase_payments = 
            (closureDoc.paymentsForCashPurchases || 0) +
            (closureDoc.paymentsToConsignmentPurchases || 0) +
            (closureDoc.advancePurchasePayments || 0) +
            (closureDoc.purchasesPaidWithPartial || 0);
        
        const total_variable_expenses = 
            (closureDoc.variableExpensePaidCash || 0) +
            (closureDoc.variableExpensePaidConsignment || 0);

        // Calcular balance final
        const final_cash_balance = 
            total_cash_sales + 
            total_consignment_sales - 
            total_purchase_payments - 
            total_variable_expenses;

        // Crear resumen de inventario básico
        const inventory_summary = {
            initial_value: 0,
            final_value: closureDoc.inventory || 0,
            sales_value: 0,
            purchases_value: 0,
            cost_value: 0,
            profit_value: 0
        };

        return {
            _id: closureDoc._id,
            company: closureDoc.business, // V3: business → V4: company
            
            // Usuario creador (NO existe en V3, se pasa como parámetro)
            created_by: created_by,
            
            // Fecha
            date: closureDoc.createdAt || new Date(),
            
            // Estado (V3 no tiene status, usar 'closed' por defecto)
            status: 'closed',
            
            // Cierres incluidos (V3 no tiene, inicializar vacío)
            included_closes: [],
            
            // Totales consolidados (calculados desde campos de V3)
            total_cash_sales: total_cash_sales,
            total_consignment_sales: total_consignment_sales,
            total_credit_sales: total_credit_sales,
            total_credit_payments: total_credit_payments,
            total_previous_credit_payments: total_previous_credit_payments,
            total_purchase_payments: total_purchase_payments,
            total_variable_expenses: total_variable_expenses,
            total_transfers: 0, // V3 no tiene transferencias
            transfer_details: [],
            
            // Balance final consolidado
            final_cash_balance: final_cash_balance,
            
            // Notas (V3 no tiene notes)
            notes: '',
            
            // Datos de inventario
            inventory_summary: inventory_summary,
            inventory_details: [],
            
            // Órdenes no pagadas (V3 no tiene)
            unpaid_archived_orders: null,
            
            // Timestamps
            createdAt: closureDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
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

module.exports = new TotalDailyCashCloseMapper();
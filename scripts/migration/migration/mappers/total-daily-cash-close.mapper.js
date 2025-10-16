/**
 * Mapper para transformar FinancialClosure (V3) → TotalDailyCashClose (V4)
 */

class TotalDailyCashCloseMapper {
    /**
     * Transforma un documento de FinancialClosure V3 a TotalDailyCashClose V4
     */
    transform(closureDoc) {
        if (!closureDoc) return null;

        return {
            _id: closureDoc._id,
            company: closureDoc.company,
            
            // Fecha del cierre total
            close_date: closureDoc.close_date || closureDoc.date || new Date(),
            
            // Totales consolidados
            total_sales: closureDoc.total_sales || 0,
            total_purchases: closureDoc.total_purchases || 0,
            total_expenses: closureDoc.total_expenses || 0,
            total_cash: closureDoc.total_cash || 0,
            total_bank: closureDoc.total_bank || 0,
            
            // Balance general
            initial_balance: closureDoc.initial_balance || 0,
            final_balance: closureDoc.final_balance || 0,
            net_profit: closureDoc.net_profit || 0,
            
            // Referencias a cierres individuales
            individual_closes: closureDoc.individual_closes || [],
            
            // Inventario
            inventory_value: closureDoc.inventory_value || 0,
            
            // Observaciones
            notes: closureDoc.notes || '',
            
            // Estado
            status: closureDoc.status || 'closed',
            
            // Campos de auditoría
            closed_by: closureDoc.closed_by || closureDoc.created_by || null,
            isArchived: closureDoc.isArchived || false,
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

        if (!transformedDoc.close_date) {
            errors.push('La fecha de cierre es requerida');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new TotalDailyCashCloseMapper();
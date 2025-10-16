const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar ClosingOfTheDay (V3) → DailyCashClose (V4)
 */

class DailyCashCloseMapper {
    /**
     * Transforma un documento de ClosingOfTheDay V3 a DailyCashClose V4
     */
    transform(closeDoc) {
        if (!closeDoc) return null;

        // Mapear bolsillo si existe
        let pocket = null;
        if (closeDoc.pocket || closeDoc.box) {
            const pocketId = closeDoc.pocket || closeDoc.box;
            pocket = idMapper.get('Pocket', pocketId.toString());
        }

        return {
            _id: closeDoc._id,
            company: closeDoc.company,
            
            // Fecha del cierre
            close_date: closeDoc.close_date || closeDoc.date || new Date(),
            
            // Bolsillo/Caja
            pocket: pocket,
            
            // Totales
            initial_balance: closeDoc.initial_balance || 0,
            total_sales: closeDoc.total_sales || 0,
            total_expenses: closeDoc.total_expenses || 0,
            total_cash: closeDoc.total_cash || 0,
            expected_balance: closeDoc.expected_balance || 0,
            actual_balance: closeDoc.actual_balance || closeDoc.final_balance || 0,
            difference: closeDoc.difference || 0,
            
            // Desglose por método de pago
            payment_methods_breakdown: closeDoc.payment_methods_breakdown || [],
            
            // Observaciones
            notes: closeDoc.notes || '',
            
            // Estado
            status: closeDoc.status || 'closed',
            
            // Campos de auditoría
            closed_by: closeDoc.closed_by || closeDoc.created_by || null,
            isArchived: closeDoc.isArchived || false,
            createdAt: closeDoc.createdAt || new Date(),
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

module.exports = new DailyCashCloseMapper();
const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar VariableExpends (V3) → VariableExpense (V4)
 */

class VariableExpenseMapper {
    /**
     * Transforma un documento de VariableExpends V3 a VariableExpense V4
     */
    transform(expenseDoc) {
        if (!expenseDoc) return null;

        // Mapear bolsillo si existe
        let pocket = null;
        if (expenseDoc.pocket || expenseDoc.box) {
            const pocketId = expenseDoc.pocket || expenseDoc.box;
            pocket = idMapper.get('Pocket', pocketId.toString());
        }

        return {
            _id: expenseDoc._id,
            company: expenseDoc.company,
            
            // Información del gasto
            description: expenseDoc.description || '',
            amount: expenseDoc.amount || 0,
            date: expenseDoc.date || new Date(),
            
            // Categoría o tipo
            category: expenseDoc.category || '',
            expense_type: expenseDoc.expense_type || expenseDoc.type || 'other',
            
            // Bolsillo/Caja
            pocket: pocket,
            
            // Observaciones
            notes: expenseDoc.notes || '',
            
            // Campos de auditoría
            created_by: expenseDoc.created_by || null,
            isArchived: expenseDoc.isArchived || false,
            createdAt: expenseDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.description) {
            errors.push('La descripción del gasto es requerida');
        }

        if (!transformedDoc.amount || transformedDoc.amount <= 0) {
            errors.push('El monto debe ser mayor a 0');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new VariableExpenseMapper();
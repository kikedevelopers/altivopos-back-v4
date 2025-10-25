const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar VariableExpends (V3) → VariableExpense (V4)
 * V3: VariableExpends tiene business, user, amount, box, note, outputRef
 * V4: VariableExpense tiene company, description, amount, balance, movements, created_by
 */

class VariableExpenseMapper {
    /**
     * Transforma un documento de VariableExpends V3 a VariableExpense V4
     */
    transform(expenseDoc) {
        if (!expenseDoc) return null;

        // Transformar usuario (V3: user → V4: created_by)
        let created_by = null;
        if (expenseDoc.user && expenseDoc.user._id) {
            created_by = {
                _id: expenseDoc.user._id,
                name: `${expenseDoc.user.name || ''} ${expenseDoc.user.lastName || ''}`.trim()
            };
        }

        return {
            _id: expenseDoc._id,
            company: expenseDoc.business, // V3: business → V4: company
            
            // Descripción (V3: note → V4: description)
            description: expenseDoc.note || expenseDoc.box || 'Gasto variable',
            
            // Monto (mismo en V3 y V4)
            amount: expenseDoc.amount || 0,
            
            // Balance (NO existe en V3, inicializar con amount)
            balance: expenseDoc.amount || 0,
            
            // Movimientos (NO existe en V3, inicializar vacío)
            movements: [],
            
            // Usuario creador (V3: user → V4: created_by)
            created_by: created_by,
            
            // Auditoría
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

        if (!transformedDoc.amount || transformedDoc.amount < 0) {
            errors.push('El monto no puede ser negativo');
        }

        if (!transformedDoc.balance || transformedDoc.balance < 0) {
            errors.push('El balance no puede ser negativo');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (!transformedDoc.created_by || !transformedDoc.created_by._id) {
            errors.push('El usuario creador es requerido');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new VariableExpenseMapper();
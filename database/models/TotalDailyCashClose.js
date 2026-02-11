const mongoose = require("mongoose");

// Esquema para los detalles de inventario
const inventoryDetailSchema = new mongoose.Schema({
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    product_name: {
        type: String,
        required: true
    },
    initial_stock: {
        type: Number,
        default: 0
    },
    final_stock: {
        type: Number,
        default: 0
    },
    sales_quantity: {
        type: Number,
        default: 0
    },
    purchases_quantity: {
        type: Number,
        default: 0
    },
    cost: {
        type: Number,
        default: 0
    },
    sales_value: {
        type: Number,
        default: 0
    },
    purchases_value: {
        type: Number,
        default: 0
    },
    profit: {
        type: Number,
        default: 0
    }
}, { _id: false });

// Esquema para el resumen de inventario
const inventorySummarySchema = new mongoose.Schema({
    initial_value: {
        type: Number,
        default: 0
    },
    final_value: {
        type: Number,
        default: 0
    },
    sales_value: {
        type: Number,
        default: 0
    },
    purchases_value: {
        type: Number,
        default: 0
    },
    cost_value: {
        type: Number,
        default: 0
    },
    profit_value: {
        type: Number,
        default: 0
    }
}, { _id: false });

// Esquema para los detalles de transferencias
const transferDetailSchema = new mongoose.Schema({
    _id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Movement',
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    source: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        name: {
            type: String,
            required: true
        },
        entity: {
            type: String,
            required: true
        }
    },
    target: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        name: {
            type: String,
            required: true
        },
        entity: {
            type: String,
            required: true
        }
    },
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Users',
            required: true
        },
        name: {
            type: String,
            required: true
        }
    },
    createdAt: {
        type: Date,
        required: true
    }
}, { _id: false });

// Esquema para los cierres individuales incluidos en el cierre total
const includedCloseSchema = new mongoose.Schema({
    _id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DailyCashClose',
        required: true
    },
    user: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Users',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
    total_cash_sales: {
        type: Number,
        default: 0
    },
    total_consignment_sales: {
        type: Number,
        default: 0
    },
    total_credit_sales: {
        type: Number,
        default: 0
    },
    total_credit_payments: {
        type: Number,
        default: 0
    },
    total_previous_credit_payments: {
        type: Number,
        default: 0
    },
    total_purchase_payments: { 
        type: Number,
        default: 0
    },
    total_variable_expenses: {
        type: Number,
        default: 0
    },
    final_cash_balance: {
        type: Number,
        default: 0
    },
    date: {
        type: Date,
        required: true
    }
}, { _id: false });

const schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
    },
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Users',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
    date: {
        type: Date,
        required: true,
        default: Date.now
    },
    status: {
        type: String,
        enum: ['open', 'closed'],
        default: 'closed'
    },
    included_closes: [includedCloseSchema],
    
    // Totales consolidados
    total_cash_sales: {
        type: Number,
        default: 0
    },
    total_consignment_sales: {
        type: Number,
        default: 0
    },
    total_credit_sales: {
        type: Number,
        default: 0
    },
    total_credit_payments: {
        type: Number,
        default: 0
    },
    total_previous_credit_payments: {
        type: Number,
        default: 0
    },
    total_purchase_payments: {
        type: Number,
        default: 0
    },
    total_variable_expenses: {
        type: Number,
        default: 0
    },
    total_transfers: {
        type: Number,
        default: 0
    },
    transfer_details: [transferDetailSchema],
    
    // Balance final consolidado
    final_cash_balance: {
        type: Number,
        default: 0
    },
    
    // Comentarios adicionales
    notes: {
        type: String,
        trim: true
    },
    
    // Datos de inventario
    inventory_summary: {
        type: inventorySummarySchema,
        default: () => ({})
    },
    inventory_details: [inventoryDetailSchema],
    
    // Órdenes no pagadas y archivadas
    unpaid_archived_orders: {
        type: Array,
        default: null
    },
    
    // Usuarios que aún no han realizado su cierre individual del día
    pending_users: [{
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        name: {
            type: String,
            required: true
        }
    }]
}, { timestamps: true, versionKey: false, collection: 'total_daily_cash_closes' });

// Método para calcular los totales consolidados
schema.methods.calculateTotals = function() {
    // Inicializar totales
    this.total_cash_sales = 0;
    this.total_consignment_sales = 0;
    this.total_credit_sales = 0;
    this.total_credit_payments = 0;
    this.total_previous_credit_payments = 0;
    this.total_purchase_payments = 0;
    this.total_variable_expenses = 0;
    this.total_transfers = this.total_transfers || 0; // Mantener el valor si ya fue establecido externamente
    
    // Sumar los totales de todos los cierres incluidos
    this.included_closes.forEach(close => {
        this.total_cash_sales += close.total_cash_sales || 0;
        this.total_consignment_sales += close.total_consignment_sales || 0;
        this.total_credit_sales += close.total_credit_sales || 0;
        this.total_credit_payments += close.total_credit_payments || 0;
        this.total_previous_credit_payments += close.total_previous_credit_payments || 0;
        this.total_purchase_payments += close.total_purchase_payments || 0;
        this.total_variable_expenses += close.total_variable_expenses || 0;
    });
    
    // Calcular balance final de efectivo consolidado
    // Las transferencias NO se incluyen en el balance final porque son movimientos entre cuentas
    // y no representan entradas o salidas de efectivo del sistema
    this.final_cash_balance = 
        this.total_cash_sales + 
        this.total_credit_payments + 
        this.total_previous_credit_payments - 
        this.total_purchase_payments - 
        this.total_variable_expenses;
};

// Middleware para calcular totales antes de guardar
schema.pre('save', function(next) {
    this.calculateTotals();
    next();
});

module.exports = mongoose.model('TotalDailyCashClose', schema);

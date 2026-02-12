const mongoose = require("mongoose");

// Esquema para los items dentro de cada categoría
const transactionItemSchema = new mongoose.Schema({
    _id: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    remission_number: {
        type: Number
    },
    order_number: {
        type: Number
    },
    invoice_number: {
        type: String
    },
    purchase_number: {
        type: String
    },
    expense_concept: {
        type: String
    },
    total: {
        type: Number,
        required: true
    },
    discount: {
        type: Number,
        default: 0
    },
    subtotal: {
        type: Number,
        default: 0
    },
    payment_method: {
        type: String
    },
    payment_channel: {
        _id: {
            type: mongoose.Schema.Types.ObjectId
        },
        name: {
            type: String
        }
    },
    client: {
        type: String
    },
    supplier: {
        type: String
    },
    date: {
        type: Date
    },
    description: {
        type: String
    },
    direction: {
        type: String,
        enum: ['in', 'out'],
    }
}, { _id: false });

// Esquema para cada categoría de transacción
const transactionCategorySchema = new mongoose.Schema({
    closure_of: {
        type: String,
        required: true,
        enum: [
            'cash_sales',              // Ventas en efectivo
            'consignment_sales',       // Ventas recibidas en consignación
            'credit_sales',            // Ventas a crédito
            'credit_payments',         // Abonos a créditos del día actual
            'previous_credit_payments', // Abonos a créditos de días anteriores
            'purchase_payments',       // Abonos a compras
            'variable_expenses',       // Gastos variables
            'cash_transfers',          // Traslados de caja (entradas/salidas)
            'cash_of_the_day'          // Efectivo del día
        ]
    },
    total: {
        type: Number,
        required: true,
        default: 0
    },
    items: [transactionItemSchema]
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
        },
        balance: {
            type: Number,
            default: 0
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
        default: 'open'
    },
    transactions: [transactionCategorySchema],
    
    // Totales calculados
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
    total_cash_transfers: {
        type: Number,
        default: 0
    },
    
    // Balance final
    final_cash_balance: {
        type: Number,
        default: 0
    },
    
    // Comentarios adicionales
    notes: {
        type: String,
        trim: true
    }
}, { timestamps: true, versionKey: false, collection: 'daily_cash_closes' });

// Método para calcular los totales
schema.methods.calculateTotals = function() {
    // Inicializar totales
    this.total_cash_sales = 0;
    this.total_consignment_sales = 0;
    this.total_credit_sales = 0;
    this.total_credit_payments = 0;
    this.total_previous_credit_payments = 0;
    this.total_purchase_payments = 0;
    this.total_variable_expenses = 0;
    this.total_cash_transfers = 0;
    
    // Calcular totales por categoría
    this.transactions.forEach(transaction => {
        switch(transaction.closure_of) {
            case 'cash_sales':
                this.total_cash_sales = transaction.total;
                break;
            case 'consignment_sales':
                this.total_consignment_sales = transaction.total;
                break;
            case 'credit_sales':
                this.total_credit_sales = transaction.total;
                break;
            case 'credit_payments':
                this.total_credit_payments = transaction.total;
                break;
            case 'previous_credit_payments':
                this.total_previous_credit_payments = transaction.total;
                break;
            case 'purchase_payments':
                this.total_purchase_payments = transaction.total;
                break;
            case 'variable_expenses':
                this.total_variable_expenses = transaction.total;
                break;
            case 'cash_transfers':
                // Valor neto del día (entradas - salidas)
                this.total_cash_transfers = transaction.total;
                break;
        }
    });
    
    // Calcular balance final de efectivo
    this.final_cash_balance = 
        this.total_cash_sales + 
        this.total_credit_payments + 
        this.total_previous_credit_payments - 
        this.total_purchase_payments - 
        this.total_variable_expenses +
        this.total_cash_transfers;
};

// Middleware para calcular totales antes de guardar
schema.pre('save', function(next) {
    this.calculateTotals();
    next();
});

module.exports = mongoose.model("DailyCashClose", schema);
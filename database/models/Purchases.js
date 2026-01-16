const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "Company"
    },
    provider: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "Provider"
    },
    method_payment: {
        type: String,
        required: true,
        enum: ['cash', 'credit', 'consignment', 'advance'],
    },
    billing_date: {
        type: Date,
        required: true
    },
    date_received: {
        type: Date,
        required: true
    },
    credit_information: {
        expiration_date: { 
            type: Date,
            // Solo requerimos expiration_date cuando el método de pago es credit
            required: function() {
                return this.method_payment === 'credit';
            }
        },
    },
    who_receives: {
        type: String,
        trim: true
    },
    invoice_number: {
        type: String,
        trim: true,
    },
    consecutive: {
        type: Number,
        min: 0,
        required: true,
    },
    sub_total: {
        type: Number,
        required: true,
        default: 0
    },
    tax_information: {
        rete_fuente: {
            concepto: { type: String, trim: true },
            base_minima_pesos: { type: Number, min: 0 },
            percentage: { type: Number },
            base_amount: { type: Number },
            amount: { type: Number },
        },
        iva: [{
            percentage: { type: Number },
            base_amount: { type: Number },
            amount: { type: Number },
        }]
    },
    total: {
        type: Number,
        required: true,
        default: 0
    },
    freight_information: {
        type: Object,
        required: false,
        default: null,
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Hulier', // Referencia al modelo Hulier
            required: false
        },
        name: {
            type: String,
            required: false
        },
        freight: {
            type: Number,
            required: false,
            default: 0
        },
    },
    purchase_lines: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PurchaseLine', // Referencia a lineas de la compra
    }],
    purchase_payments: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PurchasePayments', // Referencia a los pagos de la compra
    }],
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
}, { timestamps: true, versionKey: false, collection: 'purchases', autoIndex: true });

module.exports = mongoose.model('Purchase', schema);

    
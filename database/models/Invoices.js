const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
    },
    branch: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
        default: null
    },
    method_payment: {
        type: String,
        enum: ["cash", "credit"],
        default: undefined
    },
    invoice_type: {
        type: String,
        enum: ["order", "remission", "quote"],
        trim: true,
        required: true,
    },
    order_number: {
        type: Number,
        required: function () {
            return this.invoice_type !== 'quote'
        },
        min: 1,
    },
    quote_number: {
        type: Number,
        required: function () {
            return this.invoice_type === 'quote'
        },
        min: 1,
    },
    remission_number: {
        type: Number,
        min: 1,
    },
    subtotal: {
        type: Number,
        min: 0,
        required: true,
    },
    discount: {
        type: Number,
        min: 0,
        default: 0,
    },
    total: {
        type: Number,
        min: 0,
        required: true,
    },
    tip: {
        type: Number,
        min: 0,
        default: 0,
    },
    balance: {
        type: Number,
        min: 0,
        required: true,
        default: 0
    },
    returned: {
        type: Number,
        min: 0,
        default: 0
    },
    table: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tables',
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    invoice_lines: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InvoiceLine',
    }],
    invoice_payments: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InvoicePayment',
    }],
    credit_notes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CreditNote',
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
    edit_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },
        name: {
            type: String,
            trim: true,
        },
        edited_at: {
            type: Date,
        }
    },
    electronic_document: {
        fac_code: {
            type: String,
            trim: true,
        },
        cufe: {
            type: String,
            trim: true,
        },
        verification_url: {
            type: String,
            trim: true,
        },
        created_by: {
            _id: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            },
            name: {
                type: String,
                trim: true
            }
        },
    },
    credit_info: {
        is_credit: {
            type: Boolean,
            required: true,
            default: false,
        },
        expiration_date: {
            type: Date,
        },
        created_by: {
            _id: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            },
            name: {
                type: String,
                trim: true
            }
        }
    },
    observations: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ""
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "invoices", versionKey: false });

schema.index({ company: 1, invoice_type: 1, isArchived: 1, createdAt: -1 });
schema.index(
    { company: 1, order_number: 1 },
    {
        unique: true,
        partialFilterExpression: {
            order_number: { $type: "number" }
        }
    }
);
schema.index({ company: 1, sale_context: 1, isArchived: 1, createdAt: -1 });

schema.index(
    { company: 1, quote_number: 1 },
    {
        unique: true,
        partialFilterExpression: {
            quote_number: { $exists: true }
        }
    }
);

schema.index(
    { company: 1, remission_number: 1 },
    {
        unique: true,
        partialFilterExpression: {
            remission_number: { $exists: true }
        }
    }
);

schema.index({ company: 1, 'created_by._id': 1, isArchived: 1, invoice_type: 1, createdAt: -1 });

// Índice para reporte de créditos
schema.index({ company: 1, 'credit_info.is_credit': 1, isArchived: 1, branch: 1, balance: 1, updatedAt: -1 });

module.exports = mongoose.model("Invoice", schema);
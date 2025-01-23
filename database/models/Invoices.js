const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    invoice_type: {
        type: String,
        enum: ["order", "remission"],
        trim: true,
        required: true,
    },
    order_number: {
        type: Number,
        required: true,
        min: 1,
    },
    invoice_totals: {
        payable_amount: {
            type: Number,
            required: true,
        },
        profit_invoice: {
            type: Number,
            required: true,
        },
        profit_margin_invoice: {
            type: Number,
            required: true,
        },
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
    }
}, { timestamps: true, collection: "invoices", versionKey: false });

schema.index({ company: 1, order_number: 1 }, { unique: true });

module.exports = mongoose.model("Invoice", schema);
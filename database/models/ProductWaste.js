const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 0.01
    },
    reason: {
        type: String,
        required: true,
        trim: true,
        enum: ['damaged', 'expired', 'lost', 'theft', 'other']
    },
    description: {
        type: String,
        trim: true,
        maxlength: 500
    },
    cost_impact: {
        type: Number,
        required: true,
        min: 0
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users',
        required: true
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "product_wastes", versionKey: false, autoIndex: true });

// Índices para optimizar consultas
schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, product: 1, createdAt: -1 });
schema.index({ company: 1, user: 1, createdAt: -1 });
schema.index({ company: 1, reason: 1, createdAt: -1 });

module.exports = mongoose.model("ProductWaste", schema);

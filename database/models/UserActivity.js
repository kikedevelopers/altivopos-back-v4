const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
        index: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users',
        required: true,
        index: true
    },
    user_name: {
        type: String,
        required: true
    },
    action_type: {
        type: String,
        required: true,
        enum: [
            'login',
            'logout',
            'create_order',
            'close_order',
            'create_invoice',
            'process_payment',
            'create_product',
            'update_product',
            'create_purchase',
            'process_purchase_payment',
            'open_cash_register',
            'close_cash_register',
            'view_report',
            'other'
        ]
    },
    action_details: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    ip_address: {
        type: String
    },
    user_agent: {
        type: String
    }
}, { 
    timestamps: true, 
    collection: "user_activities", 
    versionKey: false 
});

// Índices para consultas eficientes
schema.index({ company: 1, createdAt: -1 });
schema.index({ user: 1, createdAt: -1 });
schema.index({ action_type: 1, createdAt: -1 });

module.exports = mongoose.model("UserActivity", schema);
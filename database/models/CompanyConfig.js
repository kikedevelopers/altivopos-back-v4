const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
    },
    pos: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TypePointOfSale',
        required: true,
    },
    is_electronic_billing_active: {
        type: Boolean,
        default: false,
    },
    enforce_customer_credit: {
        type: Boolean,
        default: true,
    },
    tip_percentage: {
        type: Number,
        min: 0,
        max: 100,
        default: 10,
    },
    churn_risk: {
        low_max_days: { type: Number, default: 15 },
        medium_min_days: { type: Number, default: 30 },
        high_min_days: { type: Number, default: 45 },
    },
}, { timestamps: true, collection: "companies_config", versionKey: false });

schema.index({ company: 1 });

module.exports = mongoose.model("CompanyConfig", schema);
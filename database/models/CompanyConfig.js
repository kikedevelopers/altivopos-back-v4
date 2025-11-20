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
}, { timestamps: true, collection: "companies_config", versionKey: false });

schema.index({ company: 1 });

module.exports = mongoose.model("CompanyConfig", schema);
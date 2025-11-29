const mongoose = require("mongoose");

const types_schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId },
    id: { type: Number, min: 1 },
    name: { type: String, trim: true, }
}, { _id: false, versionKey: false })

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    business_name: {
        type: String,
        trim: true,
    },
    type_organization: {
        type: types_schema,
    },
    type_liability: {
        type: types_schema,
    },
    type_regime: {
        type: types_schema,
    },
    type_document_identification: {
        type: types_schema,
    },
    document_number: {
        type: String,
        trim: true,
    },
    dv: {
        type: String,
        trim: true,
    },
    address: {
        type: String,
        trim: true,
    },
    email: {
        type: String,
        trim: true,
    },
    phone_number: {
        type: String,
        trim: true,
    },
    department: {
        type: types_schema,
    },
    municipality: {
        type: types_schema,
    },
    balance: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    group: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerClassification',
    },
    business_type: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerClassification',
    },
    customer_type: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerClassification',
    },
    zone: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerClassification',
    },
    city: {
        type: String,
        trim: true,
    },
    purchase_period_days: {
        type: Number,
        min: 0,
        default: null,
    },
    high_grace_days: {
        type: Number,
        min: 0,
        default: 0,
    },
    observations: {
        type: String,
        trim: true,
    },
    has_credit_enabled: {
        type: Boolean,
        required: true,
        default: false
    },
    credit_limit: {
        type: Number,
        default: 0,
        min: 0
    },
    credit_wallet: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "customers", versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { unique: true });
schema.index({ company: 1, group: 1 });
schema.index({ company: 1, business_type: 1 });
schema.index({ company: 1, customer_type: 1 });
schema.index({ company: 1, zone: 1 });

module.exports = mongoose.model("Customer", schema);
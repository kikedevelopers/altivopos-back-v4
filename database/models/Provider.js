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
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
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
    agent: {
        type: String,
        trim: true,
    },
    balance: {
        type: Number,
        default: 0
    },
    document_number: {
        type: String,
        trim: true,
    },
    dv: {
        type: String,
        trim: true,
    },
    phone_number: {
        type: String,
        trim: true,
    },
    type_document_identification: {
        type: types_schema,
    },
    code: {
        type: String,
        trim: true,
    },
    address: {
        type: String,
        trim: true,
    },
    retefuente: {
        concepto: {
            type: String,
            trim: true,
        },
        base_minima_pesos: {
            type: Number,
            min: 0,
        },
        tarifa: {
            type: mongoose.Schema.Types.Mixed,
        },
    },
    payment_information: {
        bank: { 
            type: String,
            trim: true,
        },
        type_of_bank_account: { 
            type: String, 
            default: "" 
        },
        bank_account_number: { 
            type: String, 
            trim: true,
        },
        bank_agreement_number: { 
            type: String, 
        },
    },
   
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "providers", versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { unique: true, partialFilterExpression: {
    isArchived: false
} });

module.exports = mongoose.model("Provider", schema);
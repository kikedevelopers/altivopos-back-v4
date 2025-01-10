const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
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
    phone_number: {
        type: String,
        trim: true,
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
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "customers", versionKey: false });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("Customer", schema);
const mongoose = require("mongoose");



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
    balance: {
        type: Number,
        default: 0
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "deliveries", versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { unique: true, partialFilterExpression: {
    isArchived: false
} });

module.exports = mongoose.model("Delivery", schema);
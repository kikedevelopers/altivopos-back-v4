const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    description: {
        type: String,
        trim: true,
        required: true,
    },
    amount: {
        type: Number,
        min: 0,
        required: true,
    },
    balance: {
        type: Number,
        min: 0,
        required: true,
    },
    tag: {
        type: String,
        trim: true,
        default: undefined,
    },
    movements: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Movement',
    }],
    isArchived: {
        type: Boolean,
        required: true,
        default: false,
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
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
    },
}, { timestamps: true, collection: "variable_expenses", versionKey: false });

schema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model("VariableExpense", schema);
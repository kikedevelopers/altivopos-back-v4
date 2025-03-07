const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    balance: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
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
}, { collection: "pockets", versionKey: false, timestamps: true });

schema.index({ company: 1, });

schema.index({ _id: 1, company: 1, });

schema.index({ name: 1, company: 1 }, {
    unique: true,
    partialFilterExpression: {
        isArchived: false
    }
});

module.exports = mongoose.model("Pocket", schema);
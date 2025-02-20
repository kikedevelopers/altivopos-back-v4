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
    table_category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TableCategory',
    },
    state: {
        type: String,
        enum: ["busy", "free"],
        default: "free",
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
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
}, { timestamps: true, collection: "tables", versionKey: false });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, state: 1 });

module.exports = mongoose.model("Tables", schema);
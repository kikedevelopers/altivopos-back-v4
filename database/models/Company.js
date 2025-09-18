const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    apidian_token: {
        type: String,
        trim: true,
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
        default: false,
    },
}, { timestamps: true, collection: "companies", versionKey: false });

schema.index({ apidian_token: 1 });
schema.index({ apidian_token: 1, createdAt: -1 });

module.exports = mongoose.model("Company", schema);
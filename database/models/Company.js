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
}, { timestamps: true, collection: "companies", versionKey: false });

module.exports = mongoose.model("Company", schema);
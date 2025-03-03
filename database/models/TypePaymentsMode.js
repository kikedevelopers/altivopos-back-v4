const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    value: {
        type: String,
        required: true,
    },
    code: {
        type: Number,
        required: true,
    },
    status: {
        type: Boolean,
        required: true,
    },
}, { collection: "typePaymentsMode", versionKey: false });

module.exports = mongoose.model("TypePaymentsMode", schema);
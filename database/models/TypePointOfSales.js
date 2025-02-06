const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    id: {
        type: Number,
        required: true,
        min: 1,
    },
    name: {
        type: String,
        trim: true,
        required: true,
    },
    value: {
        type: String,
        required: true,
    },
}, { collection: "typePointOfSale", versionKey: false });

module.exports = mongoose.model("TypePointOfSale", schema);
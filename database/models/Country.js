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
    code: {
        type: String,
        required: true,
    },
}, { collection: "countries", versionKey: false, autoIndex: true });

schema.index({ id: 1, code: 1 });

module.exports = mongoose.model("Country", schema);
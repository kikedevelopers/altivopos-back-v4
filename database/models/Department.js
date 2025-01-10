const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    id: {
        type: Number,
        required: true,
        min: 1,
    },
    country_id: {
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
}, { collection: "departments", versionKey: false });

schema.index({ id: 1 });
schema.index({ country_id: 1 });
schema.index({ id: 1, country_id: 1 });

module.exports = mongoose.model("Department", schema);
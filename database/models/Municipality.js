const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    id: {
        type: Number,
        required: true,
        min: 1,
    },
    department_id: {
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
}, { collection: "municipalities", versionKey: false });

schema.index({ id: 1 });
schema.index({ department_id: 1 });
schema.index({ id: 1, department_id: 1 });

module.exports = mongoose.model("Municipality", schema);
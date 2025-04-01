const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    company: {type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, require: true },
    isArchived: { type: Boolean, required: true, default: false },
}, { timestamps: true, versionKey: false, collection: 'hauliers' });

schema.index({ company: 1, createdAt: -1 })

module.exports = mongoose.model("Hauliers", schema);
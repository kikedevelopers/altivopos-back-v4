const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    value: {
        type: Number,
        required: true,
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
}, {collection: "packaging", versionKey: false, timestamps: true  });

schema.index({ company: 1, });
schema.index({ name: 1, company: 1 }, { unique: true });

module.exports = mongoose.model("Packaging", schema);
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
    },
    name: {
        type: String,
        required: true,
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

  
}, { timestamps: true, collection: "branches", versionKey: false });

schema.index({ company: 1, name: 1 });

module.exports = mongoose.model("Branch", schema);
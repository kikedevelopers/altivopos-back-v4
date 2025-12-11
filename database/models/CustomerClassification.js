const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    type: {
        type: String,
        enum: ["group", "business_type", "customer_type", "zone", "expense_tag"],
        required: true,
        trim: true,
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
}, { timestamps: true, collection: "customer_classifications", versionKey: false });

schema.index({ company: 1, type: 1, name: 1 }, { unique: true });
schema.index({ company: 1, type: 1, isArchived: 1, createdAt: -1 });

module.exports = mongoose.model("CustomerClassification", schema);

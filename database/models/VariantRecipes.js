const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
    },
    items: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product"
    }],
}, { collection: "variant_recipes", versionKey: false, timestamps: true });

module.exports = mongoose.model("VariantRecipe", schema);
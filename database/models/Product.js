const mongoose = require("mongoose");

const types_schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId },
    id: { type: Number, min: 1 },
    name: { type: String, trim: true, }
}, { _id: false, versionKey: false })

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    description: {
        type: String,
        trim: true,
    },
    stock: {
        type: Number,
        required: true,
        default: 0
    },
    min_stock: {
        type: Number,
        required: true,
        default: 0
    },
    skucode: {
        type: String,
        trim: true,
    },
    barcode: {
        type: String,
        trim: true,
    },
    cost: {
        type: Number,
        required: true,
    },
    prices: [{
        _id: false,
        sale_price: { type: Number, min: 0, required: true },
        profit: { type: Number, min: 0, required: true },
        percentage: { type: Number, min: 0, required: true },
    }],
    recipe: [{
        _id: false,
        item_id: { type: mongoose.Schema.Types.ObjectId },

    }],
    isCompound: {
        type: Boolean,
        required: true,
        default: false
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    }
}, { timestamps: true, collection: "products", versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { unique: true });
schema.index({ company: 1, barcode: 1 }, { unique: true });

module.exports = mongoose.model("Product", schema);
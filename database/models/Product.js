const mongoose = require("mongoose");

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
        default: 0
    },
    prices: [{
        _id: false,
        sale_price: { type: Number, min: 0, required: true },
        profit: { type: Number, min: 0, required: true },
        percentage: { type: Number, min: 0, required: true },
    }],
    recipes: [{
        _id: false,
        item_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product"
        },
        units: {
            type: Number,
        }
    }],
    variant_recipes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'VariantRecipe',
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
    provider: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Provider',
        required: false,
        default: null,
    },
    category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
    },
    consecutive: {
        type: Number,
        required: true,
        min: 1
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
    images: [{
        _id: { type: mongoose.Schema.Types.ObjectId },
        url: { type: String },
        thumbnail: { type: String },
        order: { type: Number }
    }],
    packaging: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Packaging',
    },
    show_in_pos: {
        type: Boolean,
        required: true,
        default: true
    },
}, { timestamps: true, collection: "products", versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });

schema.index({ company: 1, category: 1 }, {
    partialFilterExpression: {
        category: { $exists: true, }
    }
});

schema.index({ company: 1, isCompound: 1, isArchived: 1, createdAt: -1 });

schema.index({ company: 1, provider: 1 }, {
    partialFilterExpression: {
        provider: { $exists: true }
    }
});

schema.index({ company: 1, name: 1 }, { unique: true });

schema.index({ company: 1, barcode: 1 }, {
    unique: true,
    partialFilterExpression: {
        barcode: { $exists: true, }
    }
});

schema.index({ company: 1, consecutive: 1 }, { unique: true });

module.exports = mongoose.model("Product", schema);
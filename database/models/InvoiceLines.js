const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    invoice_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice',
        required: true
    },
    item_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    name: {
        type: String,
        trim: true,
        required: true,
    },
    cost: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El costo debe ser mayor a 0.',
        },
    },
    sale_price: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El precio de venta debe ser mayor a 0.',
        },
    },
    profit: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'La ganancia debe ser mayor a 0.',
        },
    },
    margin: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El margen debe ser mayor a 0.',
        },
    },
    invoiced_quantity: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'La cantidad facturada debe ser mayor a 0.',
        },
    },
    item_totals: {
        cost: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'El costo total debe ser mayor a 0.',
            },
        },
        sale_price: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'El precio de venta total debe ser mayor a 0.',
            },
        },
        profit: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'La ganancia total debe ser mayor a 0.',
            },
        },
        margin: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'El margen total debe ser mayor a 0.',
            },
        },
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
}, { timestamps: true, collection: "invoice_lines", versionKey: false });

schema.index({ invoice_id: 1 });
schema.index({ item_id: 1 });
schema.index({ company: 1, item_id: 1 });
schema.index({ company: 1, invoice_id: 1 });

module.exports = mongoose.model("InvoiceLine", schema);
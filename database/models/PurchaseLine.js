const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    invoice_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice', // Referencia al _id de la factura de COMPRA
        required: true
    },
    item_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: false // Cambiado a opcional para permitir migración de productos que no existen en V4
    },
    packaging: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product', // Hace referencia a modelo de EMBALAJE
            required: false // Cambiado a opcional para permitir migración de productos sin packaging
        },
        name: {
            type: String,
            trim: true,
            required: false, // Cambiado a opcional para permitir migración de productos sin packaging
        },
        value: {
            type: Number,
            required: false,
            min: 0,
            default: 1
        },
    },
    name: {
        type: String,
        trim: true,
        required: true,
    },
    subtotal: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El subtotal de la venta debe ser mayor a 0.',
        },
    },
    iva: {
        percentage: {
            type: Number,
            required: true,
            min: 0,
        },
        base_amount: {
            type: Number,
            required: true,
            min: 0,
        },
        amount: {
            type: Number,
            validate: {
                validator: function (value) {
                    return value >= 0; // Permitir valores de IVA iguales a 0
                },
                message: 'El total debe ser mayor o igual a $ 0.',
            },
        },
    },
    total: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El total de la venta debe ser mayor a 0.',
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
        subtotal: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'El subtotal de la venta debe ser mayor a 0.',
            },
        },
        iva: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value >= 0; // Permitir valores de IVA iguales a 0
                },
                message: 'El total debe ser mayor o igual a $ 0.',
            },
        },
        total: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value > 0;
                },
                message: 'El precio de venta total debe ser mayor a 0.',
            },
        },
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
}, { timestamps: true, versionKey: false, collection: 'purchase_lines', autoIndex: true });

module.exports = mongoose.model('PurchaseLine', schema);


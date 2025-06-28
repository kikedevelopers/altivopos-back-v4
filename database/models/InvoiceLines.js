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
            message: 'El costo debe ser mayor a $ 0.',
        },
    },
    total: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El total debe ser mayor a $ 0.',
        },
    },
    subtotal: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El subtotal debe ser mayor a $ 0.',
        },
    },
    profit: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'La ganancia debe ser mayor a $ 0.',
        },
    },
    margin: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El margen de ganancia debe ser mayor a 0%.',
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
    observation: {
        type: String,
        trim: true,
        default: "",
    },
    recipe: {
        type: [{
            _id: String,
            name: String,
            items: [{
                _id: String,
                name: String
            }]
        }],
        default: [],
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
        discount: {
            type: Number,
            required: true,
            validate: {
                validator: function (value) {
                    return value >= 0;
                },
                message: 'El monto del descuento de venta debe ser mayor a 0.',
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
    discount_totals: {
        base: {
            type: Number,
            default: 0,
            validate: {
                validator: function (value) {
                    return value >= 0;
                },
                message: 'El monto base del descuento debe ser mayor a $ 0.',
            },
        },
        amount: {
            type: Number,
            default: 0,
            validate: {
                validator: function (value) {
                    return value >= 0;
                },
                message: 'El monto del descuento debe ser mayor a $ 0.',
            },
        },
        percentage: {
            type: Number,
            default: 0,
            validate: {
                validator: function (value) {
                    return value >= 0;
                },
                message: 'El porcentaje del descuento debe ser mayor a $ 0.',
            },
        },
        total_discount: {
            type: Number,
            default: 0,
            validate: {
                validator: function (value) {
                    return value >= 0;
                },
                message: 'El total con descuento debe ser mayor a $ 0.',
            },
        },
    },
    pos_config: {
        price_mode: {
            type: String,
            enum: ["list", "custom"],
            required: true
        },
        price_position: {
            type: Number,
            required: true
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
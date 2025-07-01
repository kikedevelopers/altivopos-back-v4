const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    invoice_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice',
        required: true
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    means_of_payment: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'TypePaymentsMode',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        },
    },
    ref_model: {
        type: String,
        trim: true,
        enum: [require('./Users').modelName, 'Bank', require('./Customer').modelName, require('./Employees').modelName]
    },
    payment_channel: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            refPath: 'ref_model',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
    amount: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El monto del pago no puedo ser menor a 0.',
        },
    },
    payment_received: {
        type: Number,
        required: true,
        validate: {
            validator: function (value) {
                return value > 0;
            },
            message: 'El monto recibido no puedo ser menor a 0.',
        },
    },
    registered_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: require('./Users').modelName,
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
}, { timestamps: true, collection: "invoice_payments", versionKey: false });

schema.index({ company: 1, invoice_id: 1, isArchived: 1, createdAt: -1 });

module.exports = mongoose.model("InvoicePayment", schema);
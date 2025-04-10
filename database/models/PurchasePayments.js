const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    purchase_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Purchase',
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
        enum: [require('./Purchases').modelName, 'Bank', require('./Users').modelName]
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
}, { collection: "purchase_payments", versionKey: false });

module.exports = mongoose.model("PurchasePayments", schema);

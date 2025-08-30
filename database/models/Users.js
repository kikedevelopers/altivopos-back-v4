const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    last_name: {
        type: String,
        trim: true,
    },
    email: {
        type: String,
        trim: true,
        required: true,
    },
    password: {
        type: String,
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
    },
    user_type: {
        type: String,
        enum: ['super', 'admin', 'user'],
        default: 'admin'
    },
    last_login_date: {
        type: String,
    },
    phone_number: {
        type: String,
        trim: true,
    },
    balance: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
}, { timestamps: true, collection: "users", versionKey: false });

schema.index({ email: 1 });
schema.index({ business: 1, email: 1 }, { unique: true });

module.exports = mongoose.model("Users", schema);
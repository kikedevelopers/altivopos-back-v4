'use strict'
const mongoose = require('mongoose');

let Schema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    last_name: {
        type: String,
        trim: true,
        required: true
    },
    email: {
        type: String,
        required: true,
        trim: true
    },
    number_phone: {
        type: String,
        trim: true,
        required: true
    },
    password: {
        type: String,
        trim: true,
        default: null
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Company'
    },
    status: {
        type: String,
        enum: ['active', 'locked'],
        default: 'active'
    },
    isArchived: {
        type: Boolean,
        default: false
    },
    type_user: {
        type: String,
        enum: ['employee', 'cashier'],
        default: 'employee'
    },
    balance: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
    roles: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Roles'
    },
    allow_login: {
        type: Boolean,
        default: false
    },
    last_login_date: {
        type: String,
    }

}, { timestamps: true, versionKey: false, collection: 'employees' });

Schema.index({ company: 1, isArchived: 1, email: 1, status: 1, type_user: 1, createdAt: -1 }, {name: "employee_compoundIndex"})

let Model = mongoose.model('Employees', Schema);

module.exports = Model;
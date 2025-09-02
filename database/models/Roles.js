const mongoose = require('mongoose');

let Schema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company', 
        required: true
    },
    name: { 
        type: String, 
        required: true, 
    },
    internalName: { 
        type: String 
    },
    createdBy: { 
        type: String, 
        enum: ['system', 'user'], 
        required: true, 
        default: 'user' 
    },
    privileges: { 
        type: String, 
        enum: ['all', 'limited'], 
        required: true, 
        default: 'limited' 
    },
    status: { 
        type: String, 
        enum: ['active', 'locked'], 
        required: true, 
        default: 'active' 
    },
    permissions: [{ 
        type: String 
    }],

    isArchived: {
        type: Boolean,
        default: false
    },
}, { timestamps: true, versionKey: false, collection: 'roles' });

Schema.index({ 
    createdBy: 1, 
    company: 1, 
    status: 1, 
    permissions: 1, 
    privileges: 1, 
    internalName: 1, 
    createdAt: -1, 
}, {name: "roles_compoundIndex"})

let Model = mongoose.model('Roles', Schema);

module.exports = Model;
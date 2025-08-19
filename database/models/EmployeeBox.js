const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
    },
    balance: {
        type: Number,
        required: true,
        default: 0,
        min: 0
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    assigned_employee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employees',
        default: null
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        name: {
            type: String,
            trim: true,
            required: true
        }
    },
}, { 
    timestamps: true, 
    collection: "employee_boxes", 
    versionKey: false, 
    autoIndex: true 
});

// Índices optimizados para consultas frecuentes
schema.index({ company: 1, isArchived: 1 });
schema.index({ assigned_employee: 1, isArchived: 1 });
schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, name: 1 }, { 
    unique: true,
    partialFilterExpression: {
        isArchived: false
    }
});

module.exports = mongoose.model("EmployeeBox", schema);

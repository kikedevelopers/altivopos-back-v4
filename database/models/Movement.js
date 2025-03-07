const mongoose = require("mongoose");
const { ENTITIES_MOVEMENTS, MOVEMENTS_TYPES } = require("../../controllers/FinancialManagementController/constants");

const ENTITIES = ENTITIES_MOVEMENTS()

const schema = new mongoose.Schema({
    target: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: "target_entity"
    },
    target_entity: {
        type: String,
        enum: ENTITIES,
        required: true,
    },
    movement_type: {
        type: String,
        enum: MOVEMENTS_TYPES,
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    source: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: "source_entity"
    },
    source_entity: {
        type: String,
        enum: ENTITIES,
        required: true,
    },
    isArchived: {
        type: Boolean,
        required: true,
        default: false
    },
    company: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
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
}, { collection: "movements", versionKey: false, timestamps: true });

schema.index({ company: 1, });
schema.index({ company: 1, movement_type: 1, createdAt: -1 });
schema.index({ company: 1, isArchived: 1, target: 1, source: 1, movement_type: 1, 'created_by._id': 1, createdAt: -1 });

module.exports = mongoose.model("Movement", schema);
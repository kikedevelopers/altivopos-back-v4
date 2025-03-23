const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: true,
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
    company: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
    },
}, { timestamps: true, collection: "food_stations", versionKey: false });

schema.index({ company: 1, });
schema.index({ name: 1, company: 1 }, {
    unique: true,
    partialFilterExpression: {
        isArchived: false
    }
});

module.exports = mongoose.model("FoodStation", schema);
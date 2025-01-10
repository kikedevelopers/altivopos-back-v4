const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    id: {
        type: Number,
        required: true,
        min: 1,
    },
    name: {
        type: String,
        trim: true,
        required: true,
    },
    code: {
        type: String,
        required: true,
    },
}, { collection: "typeOrganizations", versionKey: false });

module.exports = mongoose.model("TypeOrganization", schema);
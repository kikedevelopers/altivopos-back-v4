const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    path: {
        type: String,
        trim: true,
        required: true,
    },
}, { collection: "database_backups", versionKey: false, timestamps: true });

module.exports = mongoose.model("DatabaseBackup", schema);
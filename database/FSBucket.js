const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const HttpError = require('../classes/HttpError');

// Configura el bucket de GridFS
let bucket;

const initializeGridFS = () => {
    const connection = mongoose.connection;

    connection.once('open', () => {
        bucket = new GridFSBucket(connection.db, {
            bucketName: 'uploads', // Nombre del bucket
        });
        console.log('GridFSBucket inicializado');
    });
}

const FSBucket = () => {
    if (!bucket) {
        throw new HttpError('GridFSBucket no está inicializado. Asegúrate de llamar a initializeGridFS.');
    }
    return bucket;
}

module.exports = { initializeGridFS, FSBucket };

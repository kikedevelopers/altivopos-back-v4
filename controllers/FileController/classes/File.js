const { default: mongoose } = 

module.exports = class File {
    constructor(){
        this.mongoose = require('mongoose');
    }
    
    async GetPublicImage({ image_id, res }){
        try {
            const { FSBucket } = require('../../../database/FSBucket');
            const bucket = FSBucket()
            const file = await bucket.find({ _id: new this.mongoose.Types.ObjectId(image_id) }).toArray();

            res.set({
                'Content-Type': file[0].contentType,
                'Content-Disposition': `inline; filename="${file[0].filename}"`,
            });

            const downloadStream = bucket.openDownloadStream(new this.mongoose.Types.ObjectId(image_id));
            downloadStream.pipe(res);
        } catch (error) {
            throw error
        }
    }
}
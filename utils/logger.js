const bunyan = require('bunyan')
const RotatingFileStream = require('bunyan-rotating-file-stream')

const logger = bunyan.createLogger({
    name: 'altivo-pos',
    streams: [{
        level: "info",
        stream: new RotatingFileStream({
            path: './logs/altivopos-%Y-%m-%d.log',
            period: "1d",
            totalFiles: 7,
            threshold: "10m",
            totalSize: "20m",
            gzip: true,
        })
        
    }]
})

module.exports = logger
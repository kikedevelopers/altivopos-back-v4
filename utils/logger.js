const bunyan = require('bunyan')
const RotatingFileStream = require('bunyan-rotating-file-stream')
const fs = require('fs')
const path = require('path')

const logDir = path.resolve(__dirname, '..', 'logs')
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true })
}

const logger = bunyan.createLogger({
    name: 'altivo-pos',
    streams: [{
        level: "info",
        stream: new RotatingFileStream({
            path: path.join(logDir, 'altivopos-%Y-%m-%d.log'),
            period: "1d",
            totalFiles: 7,
            threshold: "10m",
            totalSize: "20m",
            gzip: true,
        })
        
    }]
})

module.exports = logger
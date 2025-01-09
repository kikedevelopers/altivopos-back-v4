module.exports = class HttpError extends Error {
    constructor(message, statusCode=500, code) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
    }
}
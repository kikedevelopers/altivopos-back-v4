const ErrorHandler = (err, req, res, next) => {
    console.log(err)
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        success: false,
        error: {
            message: err.message || 'Internal Server Error',
            code: err.code || 'INTERNAL_SERVER_ERROR',
        },
    });
}

module.exports = ErrorHandler;
const logger = require("../utils/logger");

const ErrorHandler = (err, req, res, next) => {
    console.log(err)
    const statusCode = err.statusCode || 500;
    const { user, company } = (req?.locals || {})

    const message = err.message || 'Internal Server Error'

    logger.error({
        user_id: user?._id,
        user_name: `${user?.name} ${user?.last_name}`.trim(),
        company_id: company?._id,
        company_name: company?.name,
        request_data: {
            req_url: req?.originalUrl,
            req_body: req?.body,
            req_params: req?.params,
            req_query: req?.query,
        },
        error: message,
    },`Ocurrió un error, responsable ${`${user?.name} ${user?.last_name}`.trim()} de la empresa ${company?.name}.`)

    res.status(statusCode).json({
        success: false,
        error: {
            message: message,
            code: err.code || 'INTERNAL_SERVER_ERROR',
        },
    });

    next()
}

module.exports = ErrorHandler;
const logger = require("../utils/logger");

const SuccessResponseHandler = (req, res, next) => {
    let res_body = null;

    const original_json = res.json;
    res.json = function (body) {
        res_body = body;
        return original_json.apply(this, arguments);
    };

    const original_send = res.send;
    res.send = function (body) {
        res_body = body;
        return original_send.apply(this, arguments);
    };

    res.on('finish', () => {
        if ( res.statusCode >= 400 ) {
            return;
        }

        const { user, company } = (req?.locals || {})
    
        logger.info({
            user_id: user?._id,
            user_name: `${user?.name} ${user?.last_name}`.trim(),
            company_id: company?._id,
            company_name: company?.name,
            request_data: {
                req_url: req?.originalUrl,
                req_body: req?.body,
                req_params: req?.params,
                req_query: req?.query,
                res_body,
            },
        },`Respuesta exitosa devuelta a ${`${user?.name} ${user?.last_name}`.trim()} de la empresa ${company?.name}.`)
    })
    next()
}

module.exports = SuccessResponseHandler;
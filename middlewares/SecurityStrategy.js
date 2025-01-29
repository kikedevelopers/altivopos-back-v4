const HttpError = require("../classes/HttpError")
const Session = require("../controllers/UserController/classes/Session")
const logger = require("../utils/logger")
const Token = require('../utils/Token')

const securityStrategy = async (req, res, next) => {
    try {
        const Authorization = req.headers['authorization']
        if( !Authorization ) throw new HttpError('No se encontró la cabecera de autorización.', 401, 'UNAUTHORIZED')
        
        const [type, token] = Authorization.split(' ')
        if( type !== 'Bearer' ) throw new HttpError('El tipo de autorización es incorrecto.', 401, 'UNAUTHORIZED')
        const payload = await Token.verify(token)
        if( !payload ) throw new HttpError('El token no es valido.', 401, 'UNAUTHORIZED')
        const { user_id } = (payload || {})
        if(  !user_id ) throw new HttpError('No se encontró el identificador del usuario.', 401, 'UNAUTHORIZED')
        const session = new Session()
        const user = await session.data({ user_id })
        if( !user ) throw new HttpError('No se encontró el usuario.', 401, 'UNAUTHORIZED')

        const { name, last_name, _id, company } = (user || {})

        req.locals = {}
        req.locals.user = { name, last_name, full_name: `${name} ${last_name}`, _id }
        req.locals.company = { name: company.name, _id: company._id, apidian_token: (company?.apidian_token) }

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
            }
        },`El usuario ${`${name} ${last_name}`.trim()} de la empresa ${company.name} se ha autenticado exitosamente.`)

        next()
    } catch (error) {
        throw error
    }
}

module.exports = securityStrategy
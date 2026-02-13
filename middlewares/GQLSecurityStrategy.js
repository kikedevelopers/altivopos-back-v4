const { GraphQLError } = require("graphql")
const HttpError = require("../classes/HttpError")
const Session = require("../controllers/UserController/classes/Session")
const Token = require('../utils/Token')

const securityStrategy = async (req) => {
    try {
        const Authorization = req.headers['authorization']
        if( !Authorization ) throw new HttpError('No se encontró la cabecera de autorización.', 401, 'UNAUTHORIZED')
        
        const [type, token] = Authorization.split(' ')
        if( type !== 'Bearer' ) throw new HttpError('El tipo de autorización es incorrecto.', 401, 'UNAUTHORIZED')
        const payload = await Token.verify(token)
        if( !payload ) throw new HttpError('El token no es valido.', 401, 'UNAUTHORIZED')
        const { user_id, is_employee, user_type } = (payload || {})
        if(  !user_id ) throw new HttpError('No se encontró el identificador del usuario.', 401, 'UNAUTHORIZED')
        const session = new Session()
        const user = await session.data({ user_id })
        if( !user ) throw new HttpError('No se encontró el usuario.', 401, 'UNAUTHORIZED')

        const { name, last_name, _id, company } = (user || {})

        return {
            context: {
                user: (Boolean(_id) === true) ? { name, last_name, full_name: [name, last_name].filter(Boolean).join(' '), _id, is_employee: Boolean(is_employee), user_type: user_type || 'development' } : null,
                company: (Boolean(company._id) === true) ? { name: company.name, _id: company._id, apidian_token: (company?.apidian_token) } : null,
                user_id: _id,
                company_id: company._id,
            }
        }

    } catch (error) {
        throw new GraphQLError('Error de autenticación.', {
            extensions: {
                code: 'UNAUTHORIZED',
                message: error?.message || 'No autorizado.',
                http: { status: 401 }
            }
        })
    }
}

module.exports = securityStrategy
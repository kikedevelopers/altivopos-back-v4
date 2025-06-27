const HttpError = require("../classes/HttpError")
const Session = require("../controllers/UserController/classes/Session")
const Token = require('../utils/Token')

const securityStrategy = async (req, res, next) => {
    try {
        const Authorization = req.headers['authorization']
        if( !Authorization ) throw new HttpError('No se encontró la cabecera de autorización.', 401, 'UNAUTHORIZED')
        
        const [type, token] = Authorization.split(' ')
        if( type !== 'Bearer' ) throw new HttpError('El tipo de autorización es incorrecto.', 401, 'UNAUTHORIZED')
        
        // Verificar el token y obtener el payload
        const payload = await Token.verify(token)
        if( !payload ) throw new HttpError('El token no es valido.', 401, 'UNAUTHORIZED')
        
        // Extraer información del payload
        const { user_id, is_employee, user_type } = (payload || {})
        if( !user_id ) throw new HttpError('No se encontró el identificador del usuario.', 401, 'UNAUTHORIZED')
        
        // Buscar el usuario en la base de datos
        const session = new Session()
        const user = await session.data({ user_id })
        if( !user ) throw new HttpError('No se encontró el usuario.', 401, 'UNAUTHORIZED')

        // Extraer información del usuario
        const { name, last_name, _id, company } = (user || {})

        // Configurar información local para la solicitud
        req.locals = {}
        req.locals.user = { 
            name, 
            last_name, 
            full_name: `${name} ${last_name}`, 
            _id,
            is_employee: is_employee || false,
            user_type: user_type || 'development'
        }
        req.locals.company = { 
            name: company?.name, 
            _id: company?._id, 
            apidian_token: (company?.apidian_token) 
        }

        next()
    } catch (error) {
        console.error('Error en middleware de seguridad:', error)
        next(error)
    }
}

module.exports = securityStrategy
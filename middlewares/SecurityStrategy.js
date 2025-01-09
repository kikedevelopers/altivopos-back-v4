const HttpError = require("../classes/HttpError")
const Session = require("../controllers/UserController/classes/Session")
const Token = require('../utils/Token')

const securityStrategy = async (req, res, next) => {
    try {
        const Authorization = req.headers['authorization']
        if( !Authorization ) throw new HttpError('No se encontró la autorización.', 401, 'UNAUTHORIZED')
        
        const [type, token] = Authorization.split(' ')
        if( type !== 'Bearer' ) throw new HttpError('El tipo de autorización es incorrecto.', 401, 'UNAUTHORIZED')
        const payload = await Token.verify(token)
        if( !payload ) throw new HttpError('La autorización es incorrecta.', 401, 'UNAUTHORIZED')
        const { user_id } = (payload || {})
        if(  !user_id ) throw new HttpError('No se encontró el identificador del usuario.', 401, 'UNAUTHORIZED')
        const session = new Session()
        const user = await session.data({ user_id })
        if( !user ) throw new HttpError('No se encontró el usuario.', 401, 'UNAUTHORIZED')
        
        const { name, last_name, _id, company } = (user || {})

        req.locals = {}
        req.locals.user = { name, last_name, full_name: `${name} ${last_name}`, _id }
        req.locals.company = { name: company.name, _id: company._id }

        next()
    } catch (error) {
        throw error
    }
}

module.exports = securityStrategy
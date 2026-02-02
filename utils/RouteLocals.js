const routeLocals = (request) => {
    try {
        const HttpError = require('../classes/HttpError')
        const { user, company, redis_cache_key, permissions, role_privileges, role } = (request?.locals || {})
        if( !user?._id || !company?._id ) throw new HttpError('No se encontró el identificador del usuario o de la empresa.', 401, 'UNAUTHORIZED')
    
        return {
            user_id: user._id,
            company_id: company._id,
            apidian_token: (company?.apidian_token),
            is_employee: user?.is_employee || false,
            user_type: user?.user_type || user?.type_user || 'development',
            user,
            company,
            redis_cache_key,
            permissions,
            role_privileges,
            role
        }
    } catch (error) {
        throw error
    }
}

module.exports = routeLocals
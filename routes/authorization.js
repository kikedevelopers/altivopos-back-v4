const { SuccessResponse } = require('../utils/AppResponse')

const router = require('express').Router()

// Nota: Esta ruta NO usa requirePermissions. Ya está protegida por
// requireAllowedAccess y attachEmployeeRole a nivel de /api/v1 en bin/www + routes/private.js
// Devuelve los permisos efectivos del usuario autenticado para render dinámico en el front.
router.get('/GetMyRole', async (req, res) => {
    try {
        const user = req?.locals?.user || {}
        const isEmployee = Boolean(user?.is_employee)
        const userType = user?.user_type || user?.type_user || 'development'

        // Para usuarios no-empleados: admin y development tienen acceso total
        if (!isEmployee) {
            const isBypass = (userType === 'super' || userType === 'admin' || userType === 'development')
            const payload = {
                privileges: isBypass ? 'all' : 'limited',
                permissions: [],
                is_employee: false,
                user_type: userType,
            }
            return res.status(200).json(SuccessResponse({
                message: 'Rol actual obtenido exitosamente.',
                payload,
            }))
        }

        // Para empleados: usar lo adjuntado por attachEmployeeRole
        const privileges = req?.locals?.role_privileges || 'limited'
        const permissionsSet = req?.locals?.permissions || new Set()
        const permissions = Array.from(permissionsSet)

        const payload = {
            privileges,
            permissions,
            is_employee: true,
            user_type: userType,
        }

        return res.status(200).json(SuccessResponse({
            message: 'Rol actual obtenido exitosamente.',
            payload,
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router




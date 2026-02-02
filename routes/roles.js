const routeLocals = require('../utils/RouteLocals')
const { SuccessResponse } = require('../utils/AppResponse')
const RoleController = require('../controllers/RolesController')
const RoleCache = require('../utils/RoleCache')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveRole{/:role_id}', requirePermissions('manage_roles'), async (req, res) => {
    try {
        const body = req.body
        const { role_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await RoleController.SaveRole({
            ...body,
            role_id,
            user,
            company_id
        })
        
        // Asegurar que el caché se invalida después de guardar
        if (role_id) {
            RoleCache.invalidate(role_id)
        }
        RoleCache.invalidateByCompany(company_id)
        
        res.status(201).json(SuccessResponse({
            message: Boolean(role_id) ? 'Datos del rol actualizados exitosamente.' : 'Rol registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetRoles', requirePermissions('manage_roles', { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await RoleController.GetRoles({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Roles obtenidos exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetRole/{:role_id}', requirePermissions('manage_roles', { mode: 'any' }), async (req, res) => {
    try {
        const { role_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await RoleController.GetRole({ company_id, role_id })
        res.status(200).json(SuccessResponse({
            message: 'Rol obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetRolesPos', requirePermissions('manage_roles', { mode: 'any' }), async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await RoleController.GetRolesPos({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Roles obtenidos exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangeRoleStatus/{:role_id}', requirePermissions('manage_roles'), async (req, res) => {
    try {
        const { role_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await RoleController.ChangeRole({ company_id, role_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Rol archivado exitosamente' : 'Rol recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router;

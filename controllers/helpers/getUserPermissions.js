const User = require('../../database/models/Users')
const Employee = require('../../database/models/Employees')
const Role = require('../../database/models/Roles')

/**
 * Obtiene los permisos de un usuario basándose en su rol
 * @param {String} user_id - ID del usuario
 * @param {String} company_id - ID de la compañía
 * @returns {Promise<Array<String>>} Array de permisos del usuario
 */
async function getUserPermissions(user_id, company_id) {
    try {
        // Primero intentar buscar como User (admin/super)
        const user = await User.findOne({ 
            _id: user_id, 
            company: company_id 
        }).lean()
        
        if (user) {
            // Los usuarios admin/super tienen todos los permisos
            if (user.user_type === 'admin' || user.user_type === 'super') {
                console.log(`[getUserPermissions] Usuario ${user.user_type}, permisos completos`)
                // Retornar todos los permisos disponibles
                const { PERMISSIONS } = require('../../utils/permissions')
                return PERMISSIONS
            }
            
            console.log('[getUserPermissions] Usuario sin rol:', user_id)
            return []
        }
        
        // Si no es User, buscar como Employee
        const employee = await Employee.findOne({ 
            _id: user_id, 
            company: company_id 
        }).populate('roles').lean()
        
        if (!employee) {
            console.log('[getUserPermissions] Usuario/Empleado no encontrado:', user_id)
            return []
        }
        
        if (!employee.roles) {
            console.log('[getUserPermissions] Empleado sin rol:', user_id)
            return []
        }
        
        // Si roles ya está poblado, usarlo directamente
        let role = employee.roles
        
        // Si no está poblado, buscarlo
        if (typeof role === 'string' || role._id) {
            const roleId = typeof role === 'string' ? role : role._id
            role = await Role.findById(roleId).lean()
        }
        
        if (!role || !role.permissions) {
            console.log('[getUserPermissions] Rol sin permisos:', employee.roles)
            return []
        }
        
        return role.permissions || []
    } catch (error) {
        console.error('[getUserPermissions] Error:', error)
        return []
    }
}

module.exports = { getUserPermissions }

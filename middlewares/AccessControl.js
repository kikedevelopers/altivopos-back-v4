"use strict"

const HttpError = require('../classes/HttpError')
const mongoose = require('mongoose')
const Roles = require('../database/models/Roles')
const Employees = require('../database/models/Employees')
const RoleCache = require('../utils/RoleCache')
const logger = require('../utils/logger')

// Util: normalizar permisos a Set<string>
const toPermissionSet = (permissions) => {
  if (Array.isArray(permissions) === false) return new Set()
  return new Set(permissions.filter(Boolean).map(String))
}

// Middleware base: sólo permite non-employees si son super|admin|development. Empleados pasan a las siguientes validaciones
const requireAllowedAccess = async (req, res, next) => {
  try {
    const user = req?.locals?.user || {}
    const isEmployee = Boolean(user?.is_employee)
    if (!isEmployee) {
      const userType = user?.user_type
      if (userType === 'super' || userType === 'admin' || userType === 'development') return next()
      // Usuario regular sin permisos elevados
      throw new HttpError('No tiene permisos para acceder a este recurso.', 403, 'FORBIDDEN')
    }
    return next()
  } catch (error) {
    next(error)
  }
}

// Middleware para validar que usuarios sin empresa asociada no accedan a funcionalidades empresariales
// Permite acceso sin restricciones a usuarios 'super' y 'development'
const requireCompanyContext = async (req, res, next) => {
  try {
    const user = req?.locals?.user || {}
    const company = req?.locals?.company || {}
    const isEmployee = Boolean(user?.is_employee)
    const userType = user?.user_type
    
    // Los usuarios 'super' y 'development' pueden acceder sin restricciones de empresa
    if (!isEmployee && (userType === 'super' || userType === 'development')) {
      return next()
    }
    
    // Los empleados deben tener una empresa asociada (esto se valida en attachEmployeeRole)
    if (isEmployee) {
      return next()
    }
    
    // Para usuarios no empleados que no son 'super' o 'development', verificar que tengan empresa asociada
    if (!company || !company._id) {
      throw new HttpError('Debe tener una empresa asociada para acceder a esta funcionalidad.', 403, 'COMPANY_REQUIRED')
    }
    
    return next()
  } catch (error) {
    next(error)
  }
}

// Carga y valida el rol del empleado, asegurando pertenencia a la empresa actual y estado activo
const attachEmployeeRole = async (req, res, next) => {
  try {
    const user = req?.locals?.user || {}
    const company = req?.locals?.company || {}
    const isEmployee = Boolean(user?.is_employee)
    if (!isEmployee) return next()

    // El token generado en Authentication puede incluir roles y company_id para empleados
    // Aun así, validamos contra la base de datos + caché por seguridad / cambios en caliente
    const employeeId = user?._id
    const companyId = company?._id

    // Validación de IDs
    if (!mongoose.isValidObjectId(employeeId)) throw new HttpError('Identificador del empleado inválido.', 400, 'INVALID_ID')
    if (!mongoose.isValidObjectId(companyId)) throw new HttpError('Identificador del negocio inválido.', 400, 'INVALID_ID')

    // Verificar que la empresa existe y está activa
    if (!companyId) {
      throw new HttpError('No se ha especificado una empresa para validar el acceso del empleado.', 400, 'COMPANY_NOT_SPECIFIED')
    }

    // Buscar empleado para obtener role id actual
    const employee = await Employees.findOne({ _id: employeeId, company: companyId })
      .select({ roles: 1, status: 1, isArchived: 1 })
      .lean()

    if (!employee) {
      throw new HttpError('El empleado no pertenece a la empresa especificada o no existe.', 404, 'EMPLOYEE_NOT_FOUND')
    }
    if (employee.isArchived === true || employee.status !== 'active') {
      throw new HttpError('Empleado bloqueado o archivado.', 403, 'FORBIDDEN')
    }

    const roleId = employee?.roles
    if (!mongoose.isValidObjectId(roleId)) throw new HttpError('Rol del empleado inválido.', 400, 'INVALID_ID')

    // Cache
    let role = RoleCache.get(roleId)
    if (!role) {
      role = await Roles.findOne({ _id: roleId })
        .select({ company: 1, status: 1, isArchived: 1, privileges: 1, permissions: 1 })
        .lean()
      if (role) RoleCache.set(roleId, role.company, role)
    }

    if (!role) throw new HttpError('No se encontró el rol del empleado.', 404, 'ROLE_NOT_FOUND')
    if (String(role.company) !== String(companyId)) throw new HttpError('El rol no pertenece a la empresa actual.', 403, 'FORBIDDEN')
    if (role.isArchived === true || role.status !== 'active') throw new HttpError('El rol está bloqueado o archivado.', 403, 'FORBIDDEN')

    // Adjuntar a locals para uso posterior
    req.locals.role = role
    req.locals.role_privileges = role.privileges
    req.locals.permissions = toPermissionSet(role.permissions)

    return next()
  } catch (error) {
    next(error)
  }
}

// Verificar permisos por endpoint
const requirePermissions = (required, options = { mode: 'all' }) => {
  const requiredList = Array.isArray(required) ? required : [required]
  const requiredSet = new Set(requiredList.filter(Boolean).map(String))
  const mode = options?.mode === 'any' ? 'any' : 'all'

  return async (req, res, next) => {
    try {
      const user = req?.locals?.user || {}
      const isEmployee = Boolean(user?.is_employee)
      const userType = user?.user_type

      // Bypass para no empleados super/admin/development
      if (!isEmployee && (userType === 'super' || userType === 'admin' || userType === 'development')) return next()

      // Para empleados: revisar privilegios y permisos
      const rolePrivileges = req?.locals?.role_privileges
      const permissions = req?.locals?.permissions || new Set()

      if (rolePrivileges === 'all') return next()

      // Comparar permisos
      const missing = []
      if (mode === 'all') {
        for (const p of requiredSet) {
          if (!permissions.has(p)) missing.push(p)
        }
      } else {
        // any
        const hasAny = Array.from(requiredSet).some((p) => permissions.has(p))
        if (!hasAny) missing.push(...Array.from(requiredSet))
      }

      if (missing.length > 0) {
        // Observabilidad mínima
        try {
          logger?.info({
            event: 'permission_denied',
            route: req.originalUrl,
            method: req.method,
            user_id: user?._id,
            company_id: req?.locals?.company?._id,
            required: Array.from(requiredSet),
            missing,
          })
        } catch (_) {}

        const err = new HttpError('No cuenta con los permisos necesarios para realizar esta acción.', 403, 'FORBIDDEN')
        err.details = { required: Array.from(requiredSet), missing }
        throw err
      }

      return next()
    } catch (error) {
      next(error)
    }
  }
}

module.exports = {
  requireAllowedAccess,
  requireCompanyContext,
  attachEmployeeRole,
  requirePermissions,
}




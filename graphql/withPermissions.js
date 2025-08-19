"use strict"

const mongoose = require('mongoose')
const HttpError = require('../classes/HttpError')
const Roles = require('../database/models/Roles')
const Employees = require('../database/models/Employees')
const RoleCache = require('../utils/RoleCache')
const logger = require('../utils/logger')

const toSet = (arr) => new Set((Array.isArray(arr) ? arr : []).filter(Boolean).map(String))

const attachEmployeeRoleToContext = async (context) => {
  const { user, company_id } = context || {}
  if (!user?.is_employee) return context
  const employeeId = user?._id
  const companyId = company_id

  if (!mongoose.isValidObjectId(employeeId)) throw new HttpError('Identificador del empleado inválido.', 400, 'INVALID_ID')
  if (!mongoose.isValidObjectId(companyId)) throw new HttpError('Identificador del negocio inválido.', 400, 'INVALID_ID')

  const employee = await Employees.findOne({ _id: employeeId, company: companyId })
    .select({ roles: 1, status: 1, isArchived: 1 })
    .lean()

  if (!employee) throw new HttpError('No se encontró el empleado.', 404, 'EMPLOYEE_NOT_FOUND')
  if (employee.isArchived === true || employee.status !== 'active') {
    throw new HttpError('Empleado bloqueado o archivado.', 403, 'FORBIDDEN')
  }

  const roleId = employee?.roles
  if (!mongoose.isValidObjectId(roleId)) throw new HttpError('Rol del empleado inválido.', 400, 'INVALID_ID')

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

  context.role = role
  context.role_privileges = role.privileges
  context.permissions = toSet(role.permissions)
  return context
}

const withPermissions = (required, options = { mode: 'all' }) => {
  const requiredSet = toSet(Array.isArray(required) ? required : [required])
  const mode = options?.mode === 'any' ? 'any' : 'all'

  return (resolver) => async (parent, args, ctx, info) => {
    const context = ctx?.user_data?.context || {}
    const user = context?.user || {}

    // Base rule: non-employee must be admin|development
    if (!user?.is_employee) {
      const userType = user?.user_type
      if (userType !== 'admin' && userType !== 'development') {
        throw new HttpError('No tiene permisos para acceder a este recurso.', 403, 'FORBIDDEN')
      }
      // admin/dev bypass permissions
      return resolver(parent, args, ctx, info)
    }

    // Employee path: attach role if not present
    if (!context.permissions) await attachEmployeeRoleToContext(context)

    if (context.role_privileges === 'all') return resolver(parent, args, ctx, info)

    const perms = context.permissions || new Set()
    let missing = []
    if (mode === 'all') {
      for (const p of requiredSet) if (!perms.has(p)) missing.push(p)
    } else {
      const hasAny = Array.from(requiredSet).some((p) => perms.has(p))
      if (!hasAny) missing = Array.from(requiredSet)
    }

    if (missing.length > 0) {
      try {
        logger?.info({
          event: 'gql_permission_denied',
          field: info?.fieldName,
          user_id: user?._id,
          company_id: context?.company_id,
          required: Array.from(requiredSet),
          missing,
        })
      } catch (_) {}

      const err = new HttpError('No cuenta con los permisos necesarios para realizar esta acción.', 403, 'FORBIDDEN')
      err.details = { required: Array.from(requiredSet), missing }
      throw err
    }

    return resolver(parent, args, ctx, info)
  }
}

module.exports = {
  withPermissions,
  attachEmployeeRoleToContext,
}




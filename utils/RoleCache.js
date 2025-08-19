"use strict"

// Caché en memoria para Roles con TTL y referencia por company
// Preferimos una implementación simple en proceso para minimizar latencia (<1ms hit)

const DEFAULT_TTL_MS = 60_000 // 60 segundos

/**
 * Estructura interna:
 * - roleIdToEntry: Map<string, { data: any, expiresAt: number }>
 * - companyIdToRoleIds: Map<string, Set<string>>
 */
class RoleCache {
  constructor() {
    this.roleIdToEntry = new Map()
    this.companyIdToRoleIds = new Map()
    this.ttlMs = DEFAULT_TTL_MS
  }

  setTtl(ttlMs) {
    this.ttlMs = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS
  }

  get(roleId) {
    const entry = this.roleIdToEntry.get(String(roleId))
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.roleIdToEntry.delete(String(roleId))
      return null
    }
    return entry.data
  }

  set(roleId, companyId, data) {
    const key = String(roleId)
    const expiresAt = Date.now() + this.ttlMs
    this.roleIdToEntry.set(key, { data, expiresAt })

    const companyKey = String(companyId)
    if (!this.companyIdToRoleIds.has(companyKey)) {
      this.companyIdToRoleIds.set(companyKey, new Set())
    }
    this.companyIdToRoleIds.get(companyKey).add(key)
  }

  invalidate(roleId) {
    this.roleIdToEntry.delete(String(roleId))
  }

  invalidateByCompany(companyId) {
    const companyKey = String(companyId)
    const roleIds = this.companyIdToRoleIds.get(companyKey)
    if (!roleIds) return
    for (const rid of roleIds.values()) {
      this.roleIdToEntry.delete(rid)
    }
    this.companyIdToRoleIds.delete(companyKey)
  }
}

module.exports = new RoleCache()




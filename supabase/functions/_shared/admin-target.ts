/** Lower-ranked administrators cannot manage administrative identities. */
export function canManageAdministrativeTarget(isSuperAdmin: boolean, roles: readonly string[]): boolean {
  return isSuperAdmin || !roles.some(role => role === "admin" || role === "super_admin");
}
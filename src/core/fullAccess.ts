/**
 * Legacy compatibility shim.
 *
 * Historically this module exposed a hardcoded list of "full access" e-mails
 * that granted super_admin + lifetime status on the client. That is a
 * privilege-escalation risk (anyone reading the bundle sees the address; a
 * value change on the client could be spoofed).
 *
 * The single source of truth for privileged status is now the database:
 *   - `public.user_roles` (role = 'super_admin' | 'admin' | ...)
 *   - `public.profiles.plan`
 * The old e-mail machinery that kept a hardcoded address privileged
 * (`protect_super_admin_etcsuporte`, `enforce_full_access_profile`,
 * `prevent_full_access_profile_delete`, `prevent_full_access_role_downgrade`,
 * `is_full_access_email` and the e-mail branch of `handle_new_user`) was removed
 * by migration `20261216120000_remove_email_based_super_admin`. Privilege is an
 * explicit row in `user_roles`, not a consequence of the address you sign up
 * with.
 *
 * These exports remain only so existing callers keep compiling; they no longer
 * carry any e-mail hardcode.
 */
export const FULL_ACCESS_EMAILS: readonly string[] = [];

export function isFullAccessEmail(_email?: string | null): boolean {
  return false;
}

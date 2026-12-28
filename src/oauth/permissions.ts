/**
 * Maps OAuth scopes to tool permissions.
 *
 * Enforced only when OAUTH_SCOPES advertises these scopes, so issuers that use
 * other scope names keep working. Static gateway tokens are not scoped.
 */

import { scopesSupported, type OAuthMetadataEnv } from "./metadata.js";

export const READ_SCOPE = "memory:read";
export const WRITE_SCOPE = "memory:write";

export interface Permissions {
  read: boolean;
  write: boolean;
}

export const FULL_ACCESS: Permissions = { read: true, write: true };

/** `scopes` is undefined for credentials that do not carry scopes. */
export function permissionsFor(
  scopes: string[] | undefined,
  env: OAuthMetadataEnv,
): Permissions {
  const advertised = scopesSupported(env) ?? [];
  const enforced =
    advertised.includes(READ_SCOPE) || advertised.includes(WRITE_SCOPE);
  if (!scopes || !enforced) return FULL_ACCESS;
  return {
    read: scopes.includes(READ_SCOPE),
    write: scopes.includes(WRITE_SCOPE),
  };
}

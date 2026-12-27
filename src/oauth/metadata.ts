/**
 * OAuth 2.0 Protected Resource Metadata (RFC 9728) for MCP discovery.
 */

export interface OAuthMetadataEnv {
  /** Primary authorization server issuer URL. */
  OAUTH_ISSUER?: string;
  /**
   * Comma-separated authorization server issuer URLs.
   * When set, takes precedence for the `authorization_servers` array;
   * otherwise `[OAUTH_ISSUER]` is used when present.
   */
  OAUTH_AUTHORIZATION_SERVERS?: string;
  /** Comma-separated scopes advertised in `scopes_supported`. */
  OAUTH_SCOPES?: string;
  /**
   * Optional override for the protected resource identifier.
   * Defaults to `${origin}/mcp`.
   */
  OAUTH_RESOURCE?: string;
}

export interface ProtectedResourceMetadata {
  resource: string;
  authorization_servers: string[];
  bearer_methods_supported: ["header"];
  scopes_supported?: string[];
}

function splitCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** True when OAuth discovery metadata should be served. */
export function isOAuthDiscoveryConfigured(env: OAuthMetadataEnv): boolean {
  return Boolean(
    (env.OAUTH_ISSUER && env.OAUTH_ISSUER.trim()) ||
      (env.OAUTH_AUTHORIZATION_SERVERS &&
        env.OAUTH_AUTHORIZATION_SERVERS.trim()),
  );
}

export function authorizationServers(env: OAuthMetadataEnv): string[] {
  const fromList = splitCsv(env.OAUTH_AUTHORIZATION_SERVERS);
  if (fromList.length > 0) return fromList;
  const issuer = env.OAUTH_ISSUER?.trim();
  return issuer ? [issuer] : [];
}

export function scopesSupported(env: OAuthMetadataEnv): string[] | undefined {
  const scopes = splitCsv(env.OAUTH_SCOPES);
  return scopes.length > 0 ? scopes : undefined;
}

export function resourceIdentifier(
  requestUrl: URL,
  env: OAuthMetadataEnv,
): string {
  const override = env.OAUTH_RESOURCE?.trim();
  if (override) return override.replace(/\/$/, "");
  return `${requestUrl.origin}/mcp`;
}

/**
 * Build RFC 9728 Protected Resource Metadata JSON.
 * Returns null when discovery is not configured.
 */
export function buildProtectedResourceMetadata(
  requestUrl: URL,
  env: OAuthMetadataEnv,
): ProtectedResourceMetadata | null {
  if (!isOAuthDiscoveryConfigured(env)) return null;

  const servers = authorizationServers(env);
  if (servers.length === 0) return null;

  const metadata: ProtectedResourceMetadata = {
    resource: resourceIdentifier(requestUrl, env),
    authorization_servers: servers,
    bearer_methods_supported: ["header"],
  };

  const scopes = scopesSupported(env);
  if (scopes) {
    metadata.scopes_supported = scopes;
  }

  return metadata;
}

/** Well-known metadata path (root) and path-suffixed MCP variant. */
export function isProtectedResourceMetadataPath(pathname: string): boolean {
  return (
    pathname === "/.well-known/oauth-protected-resource" ||
    pathname === "/.well-known/oauth-protected-resource/mcp"
  );
}

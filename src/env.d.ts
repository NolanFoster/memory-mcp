import type { MemoryOwner } from "./owner";

declare global {
  interface Env {
    MEMORY_OWNER: DurableObjectNamespace<MemoryOwner>;

    /** Primary static gateway bearer token secret. */
    AUTH_TOKEN?: string;
    /** Alias for AUTH_TOKEN. */
    MEMORY_MCP_TOKEN?: string;

    /**
     * OAuth / OIDC issuer URL.
     * Enables RFC 9728 discovery and JWKS auto-discovery when set.
     */
    OAUTH_ISSUER?: string;
    /**
     * Comma-separated authorization server issuer URLs for
     * Protected Resource Metadata `authorization_servers`.
     */
    OAUTH_AUTHORIZATION_SERVERS?: string;
    /** Comma-separated scopes advertised in `scopes_supported`. */
    OAUTH_SCOPES?: string;
    /** Comma-separated scopes required on every JWT. */
    OAUTH_REQUIRED_SCOPES?: string;
    /** Explicit JWKS URL (skips OIDC/OAuth AS discovery). */
    OAUTH_JWKS_URL?: string;
    /** Expected JWT / OAuth audience claim. */
    OAUTH_AUDIENCE?: string;
    /** Optional override for the protected resource identifier. */
    OAUTH_RESOURCE?: string;

    /** Symmetric HS256 shared secret for JWT verification. */
    JWT_SECRET?: string;
    /** Expected JWT iss claim (falls back to OAUTH_ISSUER). */
    JWT_ISSUER?: string;
    /** Expected JWT aud claim (falls back to OAUTH_AUDIENCE). */
    JWT_AUDIENCE?: string;
    /** JWT claim used as Durable Object owner id (default: sub). */
    JWT_OWNER_CLAIM?: string;

    /** OAuth client id of the "My memories" page. Unset disables the page. */
    WEB_CLIENT_ID?: string;
  }
}

export {};

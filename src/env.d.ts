import type { MemoryOwner } from "./owner";

declare global {
  interface Env {
    MEMORY_OWNER: DurableObjectNamespace<MemoryOwner>;
    /** Primary bearer token secret. */
    AUTH_TOKEN?: string;
    /** Alias for AUTH_TOKEN. */
    MEMORY_MCP_TOKEN?: string;
  }
}

export {};

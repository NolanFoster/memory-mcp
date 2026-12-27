import {
  MEMORY_SCOPES,
  MEMORY_TIERS,
  NAMESPACE_KINDS,
  RETENTION_CLASSES,
  type MemoryScope,
  type MemoryTier,
  type NamespaceKind,
  type RememberInput,
  type RetentionClass,
  type ReviseInput,
} from "./types.js";

export class ValidationError extends Error {
  readonly code = "validation_error";
  readonly details: Record<string, unknown>;

  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ValidationError";
    this.details = details;
  }
}

const MAX_CONTENT_CHARS = 32_768;
const MAX_SCOPE_KEY_CHARS = 256;
const MAX_NAMESPACE_CHARS = 128;

function assertString(
  value: unknown,
  field: string,
  { min = 1, max = MAX_CONTENT_CHARS }: { min?: number; max?: number } = {},
): string {
  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string`, { field });
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new ValidationError(`${field} must be at least ${min} character(s)`, {
      field,
      min,
    });
  }
  if (trimmed.length > max) {
    throw new ValidationError(`${field} exceeds max length of ${max}`, {
      field,
      max,
      length: trimmed.length,
    });
  }
  return trimmed;
}

function assertEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new ValidationError(
      `${field} must be one of: ${allowed.join(", ")}`,
      { field, allowed, received: value },
    );
  }
  return value as T;
}

function assertImportance(value: unknown): number {
  if (value === undefined || value === null) {
    return 0.5;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ValidationError("importance must be a finite number in [0, 1]", {
      field: "importance",
    });
  }
  if (value < 0 || value > 1) {
    throw new ValidationError("importance must be in [0, 1]", {
      field: "importance",
      received: value,
    });
  }
  return value;
}

function optionalNullableString(
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return assertString(value, field, { min: 1, max });
}

export function validateRememberInput(input: RememberInput): RememberInput {
  const content = assertString(input.content, "content");
  const tier = assertEnum(input.tier, "tier", MEMORY_TIERS);
  const scope = assertEnum(input.scope, "scope", MEMORY_SCOPES);
  const scopeKey = optionalNullableString(input.scopeKey, "scopeKey", MAX_SCOPE_KEY_CHARS);
  const namespace = optionalNullableString(
    input.namespace,
    "namespace",
    MAX_NAMESPACE_CHARS,
  );

  let namespaceKind: NamespaceKind | null = null;
  if (input.namespaceKind !== undefined && input.namespaceKind !== null) {
    namespaceKind = assertEnum(input.namespaceKind, "namespaceKind", NAMESPACE_KINDS);
  }

  let retentionClass: RetentionClass | null = null;
  if (input.retentionClass !== undefined && input.retentionClass !== null) {
    retentionClass = assertEnum(
      input.retentionClass,
      "retentionClass",
      RETENTION_CLASSES,
    );
  }

  if ((scope === "run" || scope === "session") && !scopeKey) {
    throw new ValidationError(
      `scopeKey is required when scope is "${scope}" (use a stable run/session id so purge-on-end works)`,
      { field: "scopeKey", scope },
    );
  }

  let ttlSeconds = input.ttlSeconds;
  if (ttlSeconds !== undefined && ttlSeconds !== null) {
    if (typeof ttlSeconds !== "number" || !Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new ValidationError("ttlSeconds must be a positive number of seconds", {
        field: "ttlSeconds",
      });
    }
    ttlSeconds = Math.floor(ttlSeconds);
  }

  return {
    content,
    tier,
    scope,
    scopeKey,
    namespace,
    namespaceKind,
    retentionClass,
    importance: assertImportance(input.importance),
    pinned: Boolean(input.pinned),
    ttlSeconds: ttlSeconds ?? null,
    noExpire: Boolean(input.noExpire),
    metadata: input.metadata ?? null,
    detectDuplicates: input.detectDuplicates !== false,
  };
}

export function validateReviseInput(input: ReviseInput): ReviseInput {
  const id = assertString(input.id, "id", { min: 1, max: 128 });
  if (
    typeof input.expectedVersion !== "number" ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    throw new ValidationError(
      "expectedVersion must be a positive integer (pass the version from recall/review/remember)",
      { field: "expectedVersion" },
    );
  }

  const hasUpdate =
    input.content !== undefined ||
    input.importance !== undefined ||
    input.pinned !== undefined ||
    input.ttlSeconds !== undefined ||
    input.clearTtl === true ||
    input.metadata !== undefined;

  if (!hasUpdate) {
    throw new ValidationError(
      "revise requires at least one of: content, importance, pinned, ttlSeconds, clearTtl, metadata",
    );
  }

  let content: string | undefined;
  if (input.content !== undefined) {
    content = assertString(input.content, "content");
  }

  let importance: number | undefined;
  if (input.importance !== undefined) {
    importance = assertImportance(input.importance);
  }

  let ttlSeconds = input.ttlSeconds;
  if (ttlSeconds !== undefined && ttlSeconds !== null) {
    if (typeof ttlSeconds !== "number" || !Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new ValidationError("ttlSeconds must be a positive number of seconds", {
        field: "ttlSeconds",
      });
    }
    ttlSeconds = Math.floor(ttlSeconds);
  }

  if (input.clearTtl && ttlSeconds) {
    throw new ValidationError("clearTtl and ttlSeconds cannot both be set", {
      field: "clearTtl",
    });
  }

  return {
    id,
    expectedVersion: input.expectedVersion,
    content,
    importance,
    pinned: input.pinned === undefined ? undefined : Boolean(input.pinned),
    ttlSeconds: ttlSeconds === undefined ? undefined : ttlSeconds,
    clearTtl: Boolean(input.clearTtl),
    metadata: input.metadata,
  };
}

export function isMemoryTier(value: unknown): value is MemoryTier {
  return typeof value === "string" && (MEMORY_TIERS as readonly string[]).includes(value);
}

export function isMemoryScope(value: unknown): value is MemoryScope {
  return typeof value === "string" && (MEMORY_SCOPES as readonly string[]).includes(value);
}

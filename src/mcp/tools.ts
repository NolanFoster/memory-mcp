import { z } from "zod";
import { MemoryService } from "../core/memory-service.js";
import type {
  CheckpointInput,
  ForgetInput,
  ForgetResult,
  RecallQuery,
  RecallResult,
  RememberInput,
  RememberResult,
  ReviewQuery,
  ReviewResult,
  ReviseInput,
  ReviseResult,
  SweepResult,
} from "../core/types.js";
import { ValidationError } from "../core/validation.js";

const tierSchema = z.enum(["procedural", "scratchpad", "semantic", "episodic"]);
const scopeSchema = z.enum(["run", "session", "personal", "project"]);
const retentionSchema = z.enum(["role", "task", "session"]);
const namespaceKindSchema = z.enum(["agent", "shared"]);

export const recallInputSchema = {
  query: z
    .string()
    .min(1)
    .describe(
      "What you need right now — a task, question, or short intent. Used for ranked relevance.",
    ),
  tiers: z
    .array(tierSchema)
    .optional()
    .describe("Optional tier filter. Omit to search all tiers."),
  scopes: z
    .array(scopeSchema)
    .optional()
    .describe("Optional scope filter. Omit to search all scopes."),
  scopeKey: z
    .string()
    .optional()
    .describe("Limit to a run/session/project key when relevant."),
  namespace: z.string().optional().describe("Optional agent/shared namespace label."),
  pinnedOnly: z
    .boolean()
    .optional()
    .describe("When true, only return pinned memories."),
  budgetChars: z
    .number()
    .int()
    .min(256)
    .max(32_768)
    .optional()
    .describe("Max characters of selected content (default 4096). Whole entries only."),
};

export const rememberInputSchema = {
  content: z.string().min(1).max(32_768).describe("The memory text to store."),
  tier: tierSchema.describe(
    "procedural=rules/prefs; scratchpad=working state; semantic=durable facts; episodic=past-run summaries.",
  ),
  scope: scopeSchema.describe(
    "run/session need scopeKey; personal/project are longer-lived.",
  ),
  scopeKey: z
    .string()
    .optional()
    .describe("Required for run/session. Stable id so forget can purge on end."),
  namespace: z.string().optional(),
  namespaceKind: namespaceKindSchema.optional(),
  retentionClass: retentionSchema.optional(),
  importance: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("Importance in [0,1], default 0.5. Affects ranking."),
  pinned: z
    .boolean()
    .optional()
    .describe("Pinned memories are prioritized and reserved in recall budgets."),
  ttlSeconds: z
    .number()
    .positive()
    .optional()
    .describe(
      "Optional hard TTL in seconds. Defaults: scratchpad/run=24h, session=7d sliding, else none.",
    ),
  noExpire: z
    .boolean()
    .optional()
    .describe("When true, store with no expiry regardless of tier/scope defaults."),
  detectDuplicates: z
    .boolean()
    .optional()
    .describe("Default true. Returns duplicate status instead of inserting a twin."),
};

export const reviseInputSchema = {
  id: z.string().min(1).describe("Memory id from remember/recall/review."),
  expectedVersion: z
    .number()
    .int()
    .positive()
    .describe(
      "Optimistic concurrency token. Must match the current version or revise returns a conflict with the latest content.",
    ),
  content: z.string().min(1).max(32_768).optional(),
  importance: z.number().min(0).max(1).optional(),
  pinned: z.boolean().optional(),
  ttlSeconds: z
    .number()
    .positive()
    .optional()
    .describe("Set a new hard TTL from now (seconds)."),
  clearTtl: z
    .boolean()
    .optional()
    .describe("When true, remove expiry (durable forever)."),
};

export const forgetInputSchema = {
  id: z
    .string()
    .optional()
    .describe("Forget a single memory by id. Mutually exclusive with scope purge."),
  scope: z
    .enum(["run", "session"])
    .optional()
    .describe("Purge all memories for an ended run/session (requires scopeKey)."),
  scopeKey: z
    .string()
    .optional()
    .describe("Required when scope is set."),
};

export const checkpointInputSchema = {
  content: z
    .string()
    .min(1)
    .max(32_768)
    .describe("Working-state text to checkpoint (scratchpad)."),
  scope: z
    .enum(["run", "session"])
    .optional()
    .describe("Defaults to run."),
  scopeKey: z.string().optional().describe("Required for run/session continuity."),
  namespace: z.string().optional(),
  importance: z.number().min(0).max(1).optional(),
  pinned: z.boolean().optional(),
  ttlSeconds: z.number().positive().optional().describe("Defaults to 24h."),
  id: z
    .string()
    .optional()
    .describe("When set with expectedVersion, updates that scratchpad entry."),
  expectedVersion: z.number().int().positive().optional(),
};

export const reviewInputSchema = {
  tiers: z.array(tierSchema).optional(),
  scopes: z.array(scopeSchema).optional(),
  scopeKey: z.string().optional(),
  namespace: z.string().optional(),
  pinned: z.boolean().optional(),
  expiringWithinSeconds: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Only memories expiring within this many seconds."),
  includeExpired: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};

function textResult(payload: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text:
          typeof payload === "string"
            ? payload
            : JSON.stringify(payload, null, 2),
      },
    ],
    isError,
  };
}

function handleError(err: unknown) {
  if (err instanceof ValidationError) {
    return textResult(
      {
        error: err.code,
        message: err.message,
        details: err.details,
        hint: "Fix the invalid fields and retry. Tool schemas describe allowed values.",
      },
      true,
    );
  }
  const message = err instanceof Error ? err.message : String(err);
  return textResult(
    {
      error: "internal_error",
      message,
      hint: "Retry once. If it persists, check Worker logs and Durable Object storage.",
    },
    true,
  );
}

/** RPC-shaped owner API (Durable Object stub or in-memory test double). */
export interface OwnerApi {
  recall(query: RecallQuery): Promise<RecallResult>;
  remember(input: RememberInput): Promise<RememberResult>;
  revise(input: ReviseInput): Promise<ReviseResult>;
  forget(input: ForgetInput): Promise<ForgetResult>;
  checkpoint(input: CheckpointInput): Promise<RememberResult | ReviseResult>;
  review(query: ReviewQuery): Promise<ReviewResult>;
  sweepExpired(now?: number): Promise<SweepResult>;
}

export type OwnerStub = OwnerApi;

export function createToolHandlers(getOwner: () => OwnerApi) {
  return {
    async recall(args: z.infer<z.ZodObject<typeof recallInputSchema>>) {
      try {
        const result = await getOwner().recall({
          query: args.query,
          tiers: args.tiers,
          scopes: args.scopes,
          scopeKey: args.scopeKey,
          namespace: args.namespace,
          pinnedOnly: args.pinnedOnly,
          budgetChars: args.budgetChars,
        });
        return textResult({
          ...result,
          guidance:
            result.omittedCount > 0
              ? `${result.omittedCount} additional match(es) omitted due to character budget. Narrow tiers/scopes or raise budgetChars if needed.`
              : "All ranked matches fit within the character budget.",
        });
      } catch (err) {
        return handleError(err);
      }
    },

    async remember(args: z.infer<z.ZodObject<typeof rememberInputSchema>>) {
      try {
        const result = await getOwner().remember({
          content: args.content,
          tier: args.tier,
          scope: args.scope,
          scopeKey: args.scopeKey,
          namespace: args.namespace,
          namespaceKind: args.namespaceKind,
          retentionClass: args.retentionClass,
          importance: args.importance,
          pinned: args.pinned,
          ttlSeconds: args.ttlSeconds,
          noExpire: args.noExpire,
          detectDuplicates: args.detectDuplicates,
        });
        return textResult({
          status: result.status,
          message: result.message,
          memory: MemoryService.formatMemory(result.memory),
          existing: result.existing
            ? MemoryService.formatMemory(result.existing)
            : undefined,
        });
      } catch (err) {
        return handleError(err);
      }
    },

    async revise(args: z.infer<z.ZodObject<typeof reviseInputSchema>>) {
      try {
        const result = await getOwner().revise({
          id: args.id,
          expectedVersion: args.expectedVersion,
          content: args.content,
          importance: args.importance,
          pinned: args.pinned,
          ttlSeconds: args.ttlSeconds,
          clearTtl: args.clearTtl,
        });
        const isError = result.status === "conflict" || result.status === "not_found" || result.status === "expired";
        return textResult(
          {
            status: result.status,
            message: result.message,
            memory: result.memory
              ? MemoryService.formatMemory(result.memory)
              : undefined,
            current: result.current
              ? MemoryService.formatMemory(result.current)
              : undefined,
          },
          isError,
        );
      } catch (err) {
        return handleError(err);
      }
    },

    async forget(args: z.infer<z.ZodObject<typeof forgetInputSchema>>) {
      try {
        if (args.scope) {
          if (!args.scopeKey) {
            return textResult(
              {
                error: "validation_error",
                message: "scopeKey is required when purging a run/session scope",
                hint: "Pass the same scopeKey you used when remembering/checkpointing.",
              },
              true,
            );
          }
          const result = await getOwner().forget({
            scope: args.scope,
            scopeKey: args.scopeKey,
          });
          return textResult(result);
        }
        if (!args.id) {
          return textResult(
            {
              error: "validation_error",
              message: "Provide id to forget one memory, or scope+scopeKey to purge an ended run/session.",
            },
            true,
          );
        }
        const result = await getOwner().forget({ id: args.id });
        return textResult(result, result.status === "not_found");
      } catch (err) {
        return handleError(err);
      }
    },

    async checkpoint(args: z.infer<z.ZodObject<typeof checkpointInputSchema>>) {
      try {
        const result = await getOwner().checkpoint({
          content: args.content,
          scope: args.scope,
          scopeKey: args.scopeKey,
          namespace: args.namespace,
          importance: args.importance,
          pinned: args.pinned,
          ttlSeconds: args.ttlSeconds,
          id: args.id,
          expectedVersion: args.expectedVersion,
        });
        if (result.status === "created" || result.status === "duplicate") {
          return textResult({
            status: result.status,
            message: result.message,
            memory: MemoryService.formatMemory(result.memory),
          });
        }
        const reviseResult = result as ReviseResult;
        const isError =
          reviseResult.status === "conflict" ||
          reviseResult.status === "not_found" ||
          reviseResult.status === "expired";
        return textResult(
          {
            status: reviseResult.status,
            message: reviseResult.message,
            memory: reviseResult.memory
              ? MemoryService.formatMemory(reviseResult.memory)
              : undefined,
            current: reviseResult.current
              ? MemoryService.formatMemory(reviseResult.current)
              : undefined,
          },
          isError,
        );
      } catch (err) {
        return handleError(err);
      }
    },

    async review(args: z.infer<z.ZodObject<typeof reviewInputSchema>>) {
      try {
        const result = await getOwner().review({
          tiers: args.tiers,
          scopes: args.scopes,
          scopeKey: args.scopeKey,
          namespace: args.namespace,
          pinned: args.pinned,
          expiringWithinSeconds: args.expiringWithinSeconds,
          includeExpired: args.includeExpired,
          limit: args.limit,
          offset: args.offset,
        });
        return textResult({
          total: result.total,
          limit: result.limit,
          offset: result.offset,
          hasMore: result.hasMore,
          memories: result.memories.map((m) => MemoryService.formatMemory(m)),
          guidance: result.hasMore
            ? `More results available — call review again with offset=${result.offset + result.memories.length}.`
            : "End of page.",
        });
      } catch (err) {
        return handleError(err);
      }
    },
  };
}

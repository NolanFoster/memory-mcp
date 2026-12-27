import { MemoryService } from "../src/core/memory-service.js";
import { InMemoryStore } from "../src/core/in-memory-store.js";
import type {
  CheckpointInput,
  ForgetInput,
  RecallQuery,
  RememberInput,
  ReviewQuery,
  ReviseInput,
} from "../src/core/types.js";
import type { OwnerApi } from "../src/mcp/tools.js";

/** In-memory stand-in for the MemoryOwner Durable Object stub. */
export function createTestOwner(): {
  store: InMemoryStore;
  service: MemoryService;
  stub: OwnerApi;
} {
  const store = new InMemoryStore();
  const service = new MemoryService(store);
  const stub: OwnerApi = {
    recall: (q: RecallQuery) => service.recall(q),
    remember: (i: RememberInput) => service.remember(i),
    revise: (i: ReviseInput) => service.revise(i),
    forget: (i: ForgetInput) => service.forget(i),
    checkpoint: (i: CheckpointInput) => service.checkpoint(i),
    review: (q: ReviewQuery) => service.review(q),
    sweepExpired: (now?: number) => service.sweepExpired(now),
  };

  return { store, service, stub };
}

export function daysAgo(days: number, now = Date.now()): number {
  return now - days * 24 * 60 * 60 * 1000;
}

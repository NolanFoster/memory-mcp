import { DurableObject } from "cloudflare:workers";
import { MemoryService } from "./core/memory-service.js";
import type {
  CheckpointInput,
  ForgetInput,
  RecallQuery,
  RememberInput,
  ReviewQuery,
  ReviseInput,
} from "./core/types.js";
import { SqliteMemoryStore } from "./storage/sqlite-store.js";

/** Sweep expired memories roughly every hour. */
const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * One Durable Object per owner.
 * SQLite + FTS5 provides atomic reads/writes without concurrent overwrite loss;
 * optimistic concurrency on revise handles agent-side merge races.
 */
export class MemoryOwner extends DurableObject {
  private readonly store: SqliteMemoryStore;
  private readonly service: MemoryService;
  private migrated = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new SqliteMemoryStore(ctx.storage.sql);
    this.service = new MemoryService(this.store);
  }

  private ensureReady(): void {
    if (!this.migrated) {
      this.store.migrate();
      this.migrated = true;
    }
  }

  private async ensureAlarm(): Promise<void> {
    const existing = await this.ctx.storage.getAlarm();
    if (existing === null) {
      await this.ctx.storage.setAlarm(Date.now() + SWEEP_INTERVAL_MS);
    }
  }

  async alarm(): Promise<void> {
    this.ensureReady();
    await this.service.sweepExpired(Date.now());
    await this.ctx.storage.setAlarm(Date.now() + SWEEP_INTERVAL_MS);
  }

  async recall(query: RecallQuery) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.recall(query);
  }

  async remember(input: RememberInput) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.remember(input);
  }

  async revise(input: ReviseInput) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.revise(input);
  }

  async forget(input: ForgetInput) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.forget(input);
  }

  async checkpoint(input: CheckpointInput) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.checkpoint(input);
  }

  async review(query: ReviewQuery) {
    this.ensureReady();
    await this.ensureAlarm();
    return this.service.review(query);
  }

  async sweepExpired(now?: number) {
    this.ensureReady();
    return this.service.sweepExpired(now ?? Date.now());
  }
}

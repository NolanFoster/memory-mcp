/** Routes for the "My memories" page: sign-in, the page itself, and its API. */

import { Hono, type Context } from "hono";
import { z } from "zod";
import { MemoryService } from "../core/memory-service.js";
import type { OwnerApi } from "../mcp/tools.js";
import { fontResponse } from "./font.js";
import { memoriesPage } from "./page.js";
import {
  beginLogin,
  clearedCookies,
  finishLogin,
  isWebConfigured,
  resolveSession,
  revokeSession,
  type Fetch,
  type WebEnv,
} from "./session.js";

const PAGE_SIZE = 100;

const reviseSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    content: z
      .string()
      .max(32_768)
      .refine((s) => s.trim().length > 0)
      .optional(),
    pinned: z.boolean().optional(),
  })
  .refine((b) => b.content !== undefined || b.pinned !== undefined);

const REVISE_STATUS = {
  updated: 200,
  conflict: 409,
  not_found: 404,
  expired: 410,
} as const;

export function createWebRoutes<E extends WebEnv>(
  getOwner: (env: E, ownerId: string) => OwnerApi,
  fetchFn: Fetch = (url, init) => fetch(url, init),
) {
  const web = new Hono<{ Bindings: E }>();
  type Ctx = Context<{ Bindings: E }>;

  const setCookies = (c: Ctx, cookies: string[]) => {
    for (const value of cookies) c.header("set-cookie", value, { append: true });
  };

  // Ahead of the middleware, which marks everything else as not to be cached.
  web.get("/geist-1.woff2", () => fontResponse());

  web.use("*", async (c, next) => {
    if (!isWebConfigured(c.env)) return c.json({ error: "not_configured" }, 404);
    // SameSite does not cover sibling subdomains, so check the origin as well.
    if (
      c.req.method !== "GET" &&
      c.req.method !== "HEAD" &&
      c.req.header("origin") !== new URL(c.req.url).origin
    ) {
      return c.json({ error: "bad_origin" }, 403);
    }
    await next();
    c.header("cache-control", "no-store");
    c.header("x-content-type-options", "nosniff");
    c.header("referrer-policy", "same-origin");
  });

  web.get("/", (c) => {
    const nonce = crypto.randomUUID();
    c.header(
      "content-security-policy",
      `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; ` +
        "font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    return c.html(memoriesPage(nonce));
  });

  web.get("/login", async (c) => {
    try {
      const { location, cookies } = await beginLogin(new URL(c.req.url), c.env, fetchFn);
      setCookies(c, cookies);
      return c.redirect(location, 302);
    } catch (err) {
      console.error("web login failed", err);
      return c.redirect("/memories?error=unavailable", 302);
    }
  });

  web.get("/callback", async (c) => {
    try {
      const { error, cookies } = await finishLogin(c.req.raw, c.env, fetchFn);
      setCookies(c, cookies);
      return c.redirect(error ? `/memories?error=${error}` : "/memories", 302);
    } catch (err) {
      console.error("web callback failed", err);
      return c.redirect("/memories?error=unavailable", 302);
    }
  });

  web.post("/logout", async (c) => {
    await revokeSession(c.req.raw, c.env, fetchFn);
    setCookies(c, clearedCookies());
    return c.json({ ok: true });
  });

  /** Run `handler` for the signed-in owner if they granted `need`. */
  const withOwner = async (
    c: Ctx,
    need: "read" | "write",
    handler: (owner: OwnerApi, canWrite: boolean) => Promise<Response>,
  ): Promise<Response> => {
    const session = await resolveSession(c.req.raw, c.env, fetchFn);
    setCookies(c, session.cookies);
    if (!session.ok) {
      return c.json(
        { error: session.status === 401 ? "signed_out" : "unavailable" },
        session.status,
      );
    }
    if (!session.permissions[need]) return c.json({ error: `no_${need}` }, 403);
    return handler(getOwner(c.env, session.ownerId), session.permissions.write);
  };

  web.get("/api/memories", (c) =>
    withOwner(c, "read", async (owner, canWrite) => {
      const offset = Number(c.req.query("offset") ?? 0);
      const result = await owner.review({
        limit: PAGE_SIZE,
        offset: Number.isSafeInteger(offset) && offset > 0 ? offset : 0,
      });
      return c.json({
        memories: result.memories.map((m) => MemoryService.formatMemory(m)),
        total: result.total,
        hasMore: result.hasMore,
        canWrite,
      });
    }),
  );

  web.patch("/api/memories/:id", (c) =>
    withOwner(c, "write", async (owner) => {
      const body = reviseSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json({ error: "invalid" }, 400);
      const result = await owner.revise({ id: c.req.param("id"), ...body.data });
      return c.json(
        {
          status: result.status,
          memory: result.memory && MemoryService.formatMemory(result.memory),
        },
        REVISE_STATUS[result.status],
      );
    }),
  );

  web.delete("/api/memories/:id", (c) =>
    withOwner(c, "write", async (owner) => {
      const result = await owner.forget({ id: c.req.param("id") });
      return c.json(
        { status: result.status },
        result.status === "not_found" ? 404 : 200,
      );
    }),
  );

  return web;
}

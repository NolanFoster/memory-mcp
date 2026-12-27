import { describe, expect, it } from "vitest";
import { authenticate, isPublicPath } from "../src/auth.js";

describe("authenticate", () => {
  it("rejects missing server secret", async () => {
    const result = authenticate(new Request("https://example.com/mcp"), {});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      const body = (await result.response.json()) as { message: string };
      expect(body.message).toContain("AUTH_TOKEN");
    }
  });

  it("accepts a valid bearer token", () => {
    const result = authenticate(
      new Request("https://example.com/mcp", {
        headers: { Authorization: "Bearer secret-token" },
      }),
      { AUTH_TOKEN: "secret-token" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ownerId).toBe("default");
    }
  });

  it("accepts MEMORY_MCP_TOKEN alias and X-Memory-Owner", () => {
    const result = authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: "Bearer alias-token",
          "X-Memory-Owner": "team.alpha",
        },
      }),
      { MEMORY_MCP_TOKEN: "alias-token" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ownerId).toBe("team.alpha");
    }
  });

  it("rejects invalid tokens", async () => {
    const result = authenticate(
      new Request("https://example.com/mcp", {
        headers: { Authorization: "Bearer wrong" },
      }),
      { AUTH_TOKEN: "right" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
    }
  });
});

describe("isPublicPath", () => {
  it("marks health and root public", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/health")).toBe(true);
    expect(isPublicPath("/mcp")).toBe(false);
  });
});

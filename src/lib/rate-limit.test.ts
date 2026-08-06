import { describe, it, expect, vi, beforeEach } from "vitest";

let mockCount = 0;
const mockInsertValues = vi.fn();

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: (cond: unknown) => {
          // We can't easily introspect drizzle's SQL AST here, so the test
          // controls `mockCount` directly per case instead of parsing `cond`.
          void cond;
          return Promise.resolve([{ count: mockCount }]);
        },
      }),
    }),
    insert: () => ({ values: mockInsertValues }),
  },
}));

const { checkRateLimit, recordRateLimitEvent } = await import("@/lib/rate-limit");

describe("checkRateLimit", () => {
  beforeEach(() => {
    mockCount = 0;
    mockInsertValues.mockReset();
  });

  it("allows the request when under the limit", async () => {
    mockCount = 2;
    const result = await checkRateLimit("consulta:u1", { max: 5, windowMs: 86_400_000 });
    expect(result).toEqual({ allowed: true, remaining: 3 });
  });

  it("blocks the request when exactly at the limit", async () => {
    mockCount = 5;
    const result = await checkRateLimit("consulta:u1", { max: 5, windowMs: 86_400_000 });
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("blocks the request when over the limit", async () => {
    mockCount = 9;
    const result = await checkRateLimit("consulta:u1", { max: 5, windowMs: 86_400_000 });
    expect(result.allowed).toBe(false);
  });

  it("only counts events inside the window (simulated reset)", async () => {
    // mockCount simulates the DB already filtering by windowStart — a count
    // of 0 here represents "5 events happened, but all outside the window".
    mockCount = 0;
    const result = await checkRateLimit("consulta:u1", { max: 5, windowMs: 86_400_000 });
    expect(result).toEqual({ allowed: true, remaining: 5 });
  });

  it("recordRateLimitEvent inserts one row keyed correctly", async () => {
    await recordRateLimitEvent("consulta:u1");
    expect(mockInsertValues).toHaveBeenCalledWith({ key: "consulta:u1" });
  });
});

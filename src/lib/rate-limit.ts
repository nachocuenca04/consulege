import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimitEvents } from "@/db/schema";

export type RateLimitOptions = {
  /** Max allowed events within the window. */
  max: number;
  /** Sliding window size, in milliseconds. */
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
};

/**
 * Generic, DB-backed rate limiter (Postgres-backed, not in-memory — Vercel's
 * serverless runtime doesn't preserve process memory across invocations).
 * Checks only; call `recordRateLimitEvent` after a request is allowed
 * through and actually performs the rate-limited action.
 */
export async function checkRateLimit(
  key: string,
  opts: RateLimitOptions,
): Promise<RateLimitResult> {
  const windowStart = new Date(Date.now() - opts.windowMs);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(rateLimitEvents)
    .where(and(eq(rateLimitEvents.key, key), gte(rateLimitEvents.createdAt, windowStart)));

  if (count >= opts.max) {
    return { allowed: false, remaining: 0 };
  }
  return { allowed: true, remaining: opts.max - count };
}

export async function recordRateLimitEvent(key: string): Promise<void> {
  await db.insert(rateLimitEvents).values({ key });
}

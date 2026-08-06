import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";

/**
 * Verifies the DB precondition POST /api/consultas gates on: a freshly
 * registered profile has `consentimientoTransfIntlEn = null` until
 * POST /api/perfil/consentimiento sets it. The route's branching on this
 * value (403 CONSENT_REQUIRED when null) is covered by the mocked unit
 * test in route.test.ts — real HTTP-layer verification happens via manual
 * browser testing (requireRole needs a real Next.js request context that a
 * bare Vitest invocation can't provide; see generate-response.integration.test.ts).
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("consultas consent gate — live Supabase", () => {
  let supabase: SupabaseClient;
  let testUserId: string | undefined;

  beforeAll(async () => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const email = `consulege-test-${Date.now()}-${Math.random().toString(36).slice(2)}@gmail.com`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password: "correct-horse-battery-staple-1",
      options: { data: { nombre: "Test Consent User" } },
    });
    expect(error).toBeNull();
    testUserId = data.user?.id;
  });

  afterAll(async () => {
    if (testUserId && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
      );
      await admin.auth.admin.deleteUser(testUserId);
    }
  });

  it("a freshly registered profile has no international-transfer consent yet", async () => {
    const { db } = await import("@/db");
    const { profiles } = await import("@/db/schema");
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, testUserId!)).limit(1);

    expect(profile).toBeDefined();
    expect(profile.consentimientoTransfIntlEn).toBeNull();
  });
});

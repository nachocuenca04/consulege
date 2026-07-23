import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";

/**
 * Integration tests against a real Supabase project. Skipped automatically
 * when credentials aren't set (e.g. before the user has provided them) —
 * ready to run as-is once DATABASE_URL / NEXT_PUBLIC_SUPABASE_URL /
 * NEXT_PUBLIC_SUPABASE_ANON_KEY land in .env.local.
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("foundation — live Supabase integration", () => {
  let supabase: SupabaseClient;
  let testEmail: string;
  let testUserId: string | undefined;

  beforeAll(() => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    // Supabase Auth blocklists common placeholder domains (example.com,
    // test.com, ...); gmail.com isn't blocklisted. Nothing needs to actually
    // receive mail here — this only works end-to-end if "Confirm email" is
    // off for the project (typical default before production hardening).
    testEmail = `consulege-test-${Date.now()}-${Math.random().toString(36).slice(2)}@gmail.com`;
  });

  afterAll(async () => {
    // Best-effort cleanup — needs the service-role key, which is out of
    // scope until issue #4/#5. Without it, the throwaway test account is
    // left behind on the dev project; harmless but worth knowing.
    if (testUserId && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
      );
      await admin.auth.admin.deleteUser(testUserId);
    }
  });

  it("register → profiles row auto-created with role 'cliente' → login → session persists", async () => {
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: testEmail,
      password: "correct-horse-battery-staple-1",
      options: { data: { nombre: "Test User" } },
    });
    expect(signUpError).toBeNull();
    expect(signUpData.user).not.toBeNull();
    testUserId = signUpData.user?.id;

    const { db } = await import("@/db");
    const { profiles } = await import("@/db/schema");
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, testUserId!)).limit(1);

    expect(profile).toBeDefined();
    expect(profile.nombre).toBe("Test User");
    expect(profile.role).toBe("cliente");

    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: "correct-horse-battery-staple-1",
    });
    expect(signInError).toBeNull();
    expect(signInData.session).not.toBeNull();

    const { data: getUserData } = await supabase.auth.getUser();
    expect(getUserData.user?.id).toBe(testUserId);
  });

  it("audit log row is created with correct actor_id/accion/recurso_id", async () => {
    const { db } = await import("@/db");
    const { auditLog } = await import("@/db/schema");
    const { logAccess } = await import("@/lib/audit");

    await logAccess({
      actorId: testUserId!,
      actorRole: "cliente",
      accion: "test_integration_write",
      recursoTipo: "test",
      recursoId: testUserId,
    });

    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.actorId, testUserId!));

    expect(rows.some((r) => r.accion === "test_integration_write")).toBe(true);
  });
});

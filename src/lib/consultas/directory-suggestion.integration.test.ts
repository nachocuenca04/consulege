import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { inArray } from "drizzle-orm";
import { findSuggestedProfesionales } from "./directory-suggestion";

/**
 * Live filtering checks (issue #6, AC #1) — real Supabase Auth + Postgres.
 * Follows the same real-signup pattern as pii.integration.test.ts, since
 * profesionales.userId has a real FK to profiles(id) -> auth.users(id).
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.PROFESIONAL_PII_KEY &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("findSuggestedProfesionales — live filtering", () => {
  let supabase: SupabaseClient;
  const insertedIds: string[] = [];

  async function signUpTestUser(label: string): Promise<string> {
    const email = `consulege-suggest-test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@gmail.com`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password: "correct-horse-battery-staple-1",
      options: { data: { nombre: `Suggest Test ${label}` } },
    });
    if (error || !data.user) throw new Error(`Test signup failed: ${error?.message}`);
    return data.user.id;
  }

  beforeAll(async () => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    const { db } = await import("@/db");
    const { profesionales } = await import("@/db/schema");
    const { encryptPii } = await import("@/lib/crypto/pii");

    const [verifiedCivilId, unverifiedCivilId, verifiedLaboralId] = await Promise.all([
      signUpTestUser("verified-civil"),
      signUpTestUser("unverified-civil"),
      signUpTestUser("verified-laboral"),
    ]);

    const rows = await db
      .insert(profesionales)
      .values([
        {
          userId: verifiedCivilId,
          dniCuit: encryptPii("20-11111111-1"),
          matricula: encryptPii("MAT-VERIFIED-CIVIL"),
          especialidad: ["civil_comercial"],
          estadoVerificacion: "verificado",
        },
        {
          userId: unverifiedCivilId,
          dniCuit: encryptPii("20-22222222-2"),
          matricula: encryptPii("MAT-UNVERIFIED-CIVIL"),
          especialidad: ["civil_comercial"],
          estadoVerificacion: "pendiente",
        },
        {
          userId: verifiedLaboralId,
          dniCuit: encryptPii("20-33333333-3"),
          matricula: encryptPii("MAT-VERIFIED-LABORAL"),
          especialidad: ["laboral"],
          estadoVerificacion: "verificado",
        },
      ])
      .returning({ id: profesionales.id, matricula: profesionales.matricula });
    insertedIds.push(...rows.map((r) => r.id));
  }, 30_000);

  afterAll(async () => {
    const { db } = await import("@/db");
    const { profesionales } = await import("@/db/schema");
    if (insertedIds.length > 0) {
      await db.delete(profesionales).where(inArray(profesionales.id, insertedIds));
    }
  });

  it("includes a verified, branch-matched professional", async () => {
    const results = await findSuggestedProfesionales("civil_comercial");
    const ids = results.map((r) => r.id);
    expect(ids).toContain(insertedIds[0]);
  });

  it("excludes an unverified professional even when branch-matched", async () => {
    const results = await findSuggestedProfesionales("civil_comercial");
    const ids = results.map((r) => r.id);
    expect(ids).not.toContain(insertedIds[1]);
  });

  it("excludes a verified professional whose especialidad doesn't include the branch", async () => {
    const results = await findSuggestedProfesionales("civil_comercial");
    const ids = results.map((r) => r.id);
    expect(ids).not.toContain(insertedIds[2]);
  });

  it("never returns dniCuit/matricula in the suggestion shape", async () => {
    const results = await findSuggestedProfesionales("civil_comercial");
    for (const r of results) {
      expect(r).not.toHaveProperty("dniCuit");
      expect(r).not.toHaveProperty("matricula");
    }
  });
});

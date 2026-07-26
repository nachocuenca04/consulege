import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { encryptPii, decryptPii } from "./pii";

/**
 * Verifies issue #5 AC #5 against the real database: a direct query against
 * profesionales shows ciphertext, not plaintext, for dni_cuit/matricula.
 * Skipped when the relevant credentials aren't configured.
 *
 * profiles.id has a real FK to auth.users (confirmed against the live DB),
 * so this needs an actual Supabase Auth signup — same pattern as
 * foundation.integration.test.ts — not a synthetic UUID.
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.PROFESIONAL_PII_KEY &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("profesionales PII — live ciphertext verification", () => {
  let supabase: SupabaseClient;
  let testUserId: string;
  let insertedProfesionalId: string | undefined;

  beforeAll(async () => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const testEmail = `consulege-pii-test-${Date.now()}@gmail.com`;
    const { data, error } = await supabase.auth.signUp({
      email: testEmail,
      password: "correct-horse-battery-staple-1",
      options: { data: { nombre: "PII Ciphertext Test" } },
    });
    if (error || !data.user) throw new Error(`Test signup failed: ${error?.message}`);
    testUserId = data.user.id;
  });

  afterAll(async () => {
    const { db } = await import("@/db");
    const { profesionales } = await import("@/db/schema");
    if (insertedProfesionalId) {
      await db.delete(profesionales).where(eq(profesionales.id, insertedProfesionalId));
    }
    // profiles/auth.users rows are left behind — deleting auth.users needs
    // the service-role key, not configured yet (same known limitation noted
    // in foundation.integration.test.ts).
  });

  it("stores dni_cuit/matricula as ciphertext, not plaintext, and decrypts correctly on read", async () => {
    const { db } = await import("@/db");
    const { profesionales } = await import("@/db/schema");

    const plainDni = "20-11223344-5";
    const plainMatricula = "MAT-99887";

    const [row] = await db
      .insert(profesionales)
      .values({
        userId: testUserId,
        dniCuit: encryptPii(plainDni),
        matricula: encryptPii(plainMatricula),
        especialidad: ["civil_comercial"],
      })
      .returning({ id: profesionales.id });
    insertedProfesionalId = row.id;

    const [stored] = await db
      .select({ dniCuit: profesionales.dniCuit, matricula: profesionales.matricula })
      .from(profesionales)
      .where(eq(profesionales.id, row.id));

    expect(stored.dniCuit).not.toBe(plainDni);
    expect(stored.dniCuit).not.toContain(plainDni);
    expect(stored.matricula).not.toBe(plainMatricula);
    expect(stored.matricula).not.toContain(plainMatricula);

    expect(decryptPii(stored.dniCuit)).toBe(plainDni);
    expect(decryptPii(stored.matricula)).toBe(plainMatricula);
  });
});

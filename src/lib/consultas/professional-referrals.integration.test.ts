import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { listReferralsForProfesional } from "./professional-referrals";

/**
 * Live consent-gating checks (issue #6, AC #3) — real Supabase Auth +
 * Postgres. Same real-signup pattern as pii.integration.test.ts /
 * directory-suggestion.integration.test.ts.
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.PROFESIONAL_PII_KEY &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasServiceRoleKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe.skipIf(!hasCreds)("listReferralsForProfesional — live consent gating", () => {
  let supabase: SupabaseClient;
  let clienteId: string;
  let profesionalRowId: string;
  let consultaId: string;
  let consentimientoId: string;

  beforeAll(async () => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    const { db } = await import("@/db");
    const { profesionales, consultas, consentimientos } = await import("@/db/schema");
    const { encryptPii } = await import("@/lib/crypto/pii");

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const [{ data: clienteData, error: clienteErr }, { data: profesionalData, error: profesionalErr }] =
      await Promise.all([
        supabase.auth.signUp({
          email: `consulege-referral-cliente-${suffix}@gmail.com`,
          password: "correct-horse-battery-staple-1",
          options: { data: { nombre: "Referral Test Cliente" } },
        }),
        supabase.auth.signUp({
          email: `consulege-referral-profesional-${suffix}@gmail.com`,
          password: "correct-horse-battery-staple-1",
          options: { data: { nombre: "Referral Test Profesional" } },
        }),
      ]);
    if (clienteErr || !clienteData.user) throw new Error(`Cliente signup failed: ${clienteErr?.message}`);
    if (profesionalErr || !profesionalData.user) {
      throw new Error(`Profesional signup failed: ${profesionalErr?.message}`);
    }
    clienteId = clienteData.user.id;

    const [profesionalRow] = await db
      .insert(profesionales)
      .values({
        userId: profesionalData.user.id,
        dniCuit: encryptPii("20-44444444-4"),
        matricula: encryptPii("MAT-REFERRAL-TEST"),
        especialidad: ["civil_comercial"],
        estadoVerificacion: "verificado",
      })
      .returning({ id: profesionales.id });
    profesionalRowId = profesionalRow.id;

    const [consultaRow] = await db
      .insert(consultas)
      .values({
        clienteId,
        ramaDerecho: "civil_comercial",
        textoCaso: "Conflicto de locación por falta de pago.",
        estado: "completada",
      })
      .returning({ id: consultas.id });
    consultaId = consultaRow.id;

    const [consentimientoRow] = await db
      .insert(consentimientos)
      .values({
        consultaId,
        profesionalId: profesionalRowId,
        resumenAnonimizado: "Conflicto de locación por falta de pago de varios meses consecutivos.",
      })
      .returning({ id: consentimientos.id });
    consentimientoId = consentimientoRow.id;
  }, 30_000);

  afterAll(async () => {
    const { db } = await import("@/db");
    const { profesionales, consultas, consentimientos } = await import("@/db/schema");
    if (consentimientoId) await db.delete(consentimientos).where(eq(consentimientos.id, consentimientoId));
    if (consultaId) await db.delete(consultas).where(eq(consultas.id, consultaId));
    if (profesionalRowId) await db.delete(profesionales).where(eq(profesionales.id, profesionalRowId));
  });

  it("shows only the anonymized summary before consent is granted", async () => {
    const referrals = await listReferralsForProfesional(profesionalRowId);
    const referral = referrals.find((r) => r.id === consentimientoId);
    expect(referral).toBeDefined();
    expect(referral!.resumenAnonimizado).toContain("locación");
    expect(referral!.consentimientoOtorgado).toBe(false);
    expect(referral!.cliente).toBeUndefined();
  });

  it.skipIf(!hasServiceRoleKey)(
    "reveals the client's name and email once consentimiento_otorgado is true",
    async () => {
      const { db } = await import("@/db");
      const { consentimientos } = await import("@/db/schema");
      await db
        .update(consentimientos)
        .set({ consentimientoOtorgado: true, consentimientoEn: new Date() })
        .where(eq(consentimientos.id, consentimientoId));

      const referrals = await listReferralsForProfesional(profesionalRowId);
      const referral = referrals.find((r) => r.id === consentimientoId);
      expect(referral).toBeDefined();
      expect(referral!.consentimientoOtorgado).toBe(true);
      expect(referral!.cliente).toBeDefined();
      expect(referral!.cliente!.nombre).toBe("Referral Test Cliente");
      expect(referral!.cliente!.email).toBeTruthy();
    },
  );
});

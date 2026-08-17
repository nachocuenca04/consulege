import { describe, it, expect, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";

/**
 * Live hard-delete verification (issue #7, epic DoD #5 — Ley 25.326
 * immediate hard-delete on request). Tests the underlying DB cascade
 * directly rather than the Route Handler (same `requireRole()`/`cookies()`
 * constraint as every other integration test in this repo — see #4's
 * generate-response.integration.test.ts for the full rationale). Only ever
 * touches throwaway accounts this file creates itself.
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("consulta hard-delete — live cascade", () => {
  let supabase: SupabaseClient;
  let clienteId: string;
  let profesionalRowId: string;
  const cleanupConsultaIds: string[] = [];

  afterAll(async () => {
    const { db } = await import("@/db");
    const { consultas } = await import("@/db/schema");
    for (const id of cleanupConsultaIds) {
      await db.delete(consultas).where(eq(consultas.id, id)).catch(() => {});
    }
  });

  it(
    "deleting a consulta cascades to its consentimientos rows",
    async () => {
      supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const { data: clienteData, error: clienteErr } = await supabase.auth.signUp({
        email: `consulege-delete-test-cliente-${suffix}@gmail.com`,
        password: "correct-horse-battery-staple-1",
        options: { data: { nombre: "Delete Test Cliente" } },
      });
      if (clienteErr || !clienteData.user) throw new Error(`signup failed: ${clienteErr?.message}`);
      clienteId = clienteData.user.id;

      const { data: profesionalData, error: profesionalErr } = await supabase.auth.signUp({
        email: `consulege-delete-test-profesional-${suffix}@gmail.com`,
        password: "correct-horse-battery-staple-1",
        options: { data: { nombre: "Delete Test Profesional" } },
      });
      if (profesionalErr || !profesionalData.user) throw new Error(`signup failed: ${profesionalErr?.message}`);

      const { db } = await import("@/db");
      const { consultas, consentimientos, profesionales } = await import("@/db/schema");
      const { encryptPii } = await import("@/lib/crypto/pii");

      const [profesionalRow] = await db
        .insert(profesionales)
        .values({
          userId: profesionalData.user.id,
          dniCuit: encryptPii("20-66666666-6"),
          matricula: encryptPii("MAT-DELETE-TEST"),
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
          textoCaso: "Consulta de prueba para verificar el hard-delete.",
          estado: "completada",
        })
        .returning({ id: consultas.id });
      cleanupConsultaIds.push(consultaRow.id);

      const [consentimientoRow] = await db
        .insert(consentimientos)
        .values({
          consultaId: consultaRow.id,
          profesionalId: profesionalRowId,
          resumenAnonimizado: "Resumen de prueba.",
        })
        .returning({ id: consentimientos.id });

      // The actual hard-delete under test.
      await db.delete(consultas).where(eq(consultas.id, consultaRow.id));

      const remainingConsulta = await db.select().from(consultas).where(eq(consultas.id, consultaRow.id));
      expect(remainingConsulta).toHaveLength(0);

      const remainingConsentimiento = await db
        .select()
        .from(consentimientos)
        .where(eq(consentimientos.id, consentimientoRow.id));
      expect(remainingConsentimiento).toHaveLength(0);
    },
    30_000,
  );
});

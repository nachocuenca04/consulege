import { describe, it, expect, beforeAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { deleteAuthUser } from "@/lib/supabase/admin";

/**
 * Live account hard-delete verification (issue #7, epic DoD #5). Exercises
 * the real cascade chain driven by a single deleteAuthUser() call:
 * auth.users -> profiles (CASCADE, pre-existing) -> consultas/profesionales
 * (CASCADE) -> consentimientos (CASCADE); audit_log.actorId and
 * profesionales.verificadoPor use SET NULL instead, so records that
 * reference a deleted actor survive with the attribution removed rather
 * than being destroyed. Only ever touches throwaway accounts this file
 * creates itself.
 */
const hasCreds =
  !!process.env.DATABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
  !!process.env.PROFESIONAL_PII_KEY &&
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe.skipIf(!hasCreds)("account hard-delete — live cascade", () => {
  let supabase: SupabaseClient;

  beforeAll(() => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  });

  async function signUpTestUser(label: string): Promise<string> {
    const email = `consulege-account-delete-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@gmail.com`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password: "correct-horse-battery-staple-1",
      options: { data: { nombre: `Account Delete Test ${label}` } },
    });
    if (error || !data.user) throw new Error(`signup failed: ${error?.message}`);
    return data.user.id;
  }

  it(
    "deleting a cliente account cascades their consultas",
    async () => {
      const clienteId = await signUpTestUser("cliente");
      const { db } = await import("@/db");
      const { consultas, profiles } = await import("@/db/schema");

      const [consultaRow] = await db
        .insert(consultas)
        .values({
          clienteId,
          ramaDerecho: "civil_comercial",
          textoCaso: "Consulta de prueba para hard-delete de cuenta.",
          estado: "completada",
        })
        .returning({ id: consultas.id });

      await deleteAuthUser(clienteId);

      const remainingProfile = await db.select().from(profiles).where(eq(profiles.id, clienteId));
      expect(remainingProfile).toHaveLength(0);

      const remainingConsulta = await db.select().from(consultas).where(eq(consultas.id, consultaRow.id));
      expect(remainingConsulta).toHaveLength(0);
    },
    30_000,
  );

  it(
    "deleting a profesional account cascades their profesionales row and referrals",
    async () => {
      const profesionalUserId = await signUpTestUser("profesional");
      const clienteId = await signUpTestUser("cliente-for-profesional");
      const { db } = await import("@/db");
      const { consultas, consentimientos, profesionales } = await import("@/db/schema");
      const { encryptPii } = await import("@/lib/crypto/pii");

      const [profesionalRow] = await db
        .insert(profesionales)
        .values({
          userId: profesionalUserId,
          dniCuit: encryptPii("20-77777777-7"),
          matricula: encryptPii("MAT-ACCOUNT-DELETE-TEST"),
          especialidad: ["laboral"],
          estadoVerificacion: "verificado",
        })
        .returning({ id: profesionales.id });

      const [consultaRow] = await db
        .insert(consultas)
        .values({
          clienteId,
          ramaDerecho: "laboral",
          textoCaso: "Otra consulta de prueba.",
          estado: "completada",
        })
        .returning({ id: consultas.id });

      const [consentimientoRow] = await db
        .insert(consentimientos)
        .values({
          consultaId: consultaRow.id,
          profesionalId: profesionalRow.id,
          resumenAnonimizado: "Resumen de prueba.",
        })
        .returning({ id: consentimientos.id });

      await deleteAuthUser(profesionalUserId);

      const remainingProfesional = await db
        .select()
        .from(profesionales)
        .where(eq(profesionales.id, profesionalRow.id));
      expect(remainingProfesional).toHaveLength(0);

      const remainingConsentimiento = await db
        .select()
        .from(consentimientos)
        .where(eq(consentimientos.id, consentimientoRow.id));
      expect(remainingConsentimiento).toHaveLength(0);

      // Cleanup the cliente side (not cascaded by this account's deletion).
      await db.delete(consultas).where(eq(consultas.id, consultaRow.id));
      await deleteAuthUser(clienteId);
    },
    30_000,
  );

  it(
    "deleting an admin account preserves — but unlinks — records that reference them (SET NULL, not CASCADE)",
    async () => {
      const verifierId = await signUpTestUser("verifier");
      const profesionalUserId = await signUpTestUser("profesional-verified-by");
      const { db } = await import("@/db");
      const { auditLog, profesionales } = await import("@/db/schema");
      const { encryptPii } = await import("@/lib/crypto/pii");
      const { logAccess } = await import("@/lib/audit");

      const [profesionalRow] = await db
        .insert(profesionales)
        .values({
          userId: profesionalUserId,
          dniCuit: encryptPii("20-88888888-8"),
          matricula: encryptPii("MAT-SET-NULL-TEST"),
          especialidad: ["derecho_familia"],
          estadoVerificacion: "verificado",
          verificadoPor: verifierId,
        })
        .returning({ id: profesionales.id });

      await logAccess({
        actorId: verifierId,
        actorRole: "admin",
        accion: "read_profesional_pii",
        recursoTipo: "profesionales",
        recursoId: profesionalRow.id,
        motivo: "Verificación de prueba para hard-delete.",
      });

      await deleteAuthUser(verifierId);

      const [survivingProfesional] = await db
        .select({ verificadoPor: profesionales.verificadoPor })
        .from(profesionales)
        .where(eq(profesionales.id, profesionalRow.id));
      expect(survivingProfesional).toBeDefined();
      expect(survivingProfesional.verificadoPor).toBeNull();

      const [survivingAuditRow] = await db
        .select({ actorId: auditLog.actorId, accion: auditLog.accion })
        .from(auditLog)
        .where(eq(auditLog.recursoId, profesionalRow.id));
      expect(survivingAuditRow).toBeDefined();
      expect(survivingAuditRow.actorId).toBeNull();

      // Cleanup.
      await db.delete(profesionales).where(eq(profesionales.id, profesionalRow.id));
      await deleteAuthUser(profesionalUserId);
    },
    30_000,
  );
});

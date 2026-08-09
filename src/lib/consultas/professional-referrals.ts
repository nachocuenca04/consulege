import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consentimientos, consultas, profiles, type ConsultaRama } from "@/db/schema";
import { getClientEmail } from "@/lib/supabase/admin";

export type ReferralView = {
  id: string;
  resumenAnonimizado: string;
  ramaDerecho: ConsultaRama;
  consentimientoOtorgado: boolean;
  consentimientoEn: Date | null;
  createdAt: Date;
  cliente?: { nombre: string; email: string | null };
};

/**
 * A professional's own incoming referrals (issue #6, AC #3). The client's
 * name/email is only attached once `consentimientoOtorgado = true` —
 * fetched from Supabase-managed auth.users per row, never stored locally,
 * and never computed for a row that hasn't been granted.
 */
export async function listReferralsForProfesional(profesionalId: string): Promise<ReferralView[]> {
  const rows = await db
    .select({
      id: consentimientos.id,
      resumenAnonimizado: consentimientos.resumenAnonimizado,
      consentimientoOtorgado: consentimientos.consentimientoOtorgado,
      consentimientoEn: consentimientos.consentimientoEn,
      createdAt: consentimientos.createdAt,
      ramaDerecho: consultas.ramaDerecho,
      clienteId: consultas.clienteId,
      clienteNombre: profiles.nombre,
    })
    .from(consentimientos)
    .innerJoin(consultas, eq(consentimientos.consultaId, consultas.id))
    .innerJoin(profiles, eq(consultas.clienteId, profiles.id))
    .where(eq(consentimientos.profesionalId, profesionalId));

  return Promise.all(
    rows.map(async (row): Promise<ReferralView> => {
      const base: ReferralView = {
        id: row.id,
        resumenAnonimizado: row.resumenAnonimizado,
        ramaDerecho: row.ramaDerecho as ConsultaRama,
        consentimientoOtorgado: row.consentimientoOtorgado,
        consentimientoEn: row.consentimientoEn,
        createdAt: row.createdAt,
      };
      if (!row.consentimientoOtorgado) return base;

      return {
        ...base,
        cliente: { nombre: row.clienteNombre, email: await getClientEmail(row.clienteId) },
      };
    }),
  );
}

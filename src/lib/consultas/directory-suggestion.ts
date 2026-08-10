import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profesionales, type RamaDerecho } from "@/db/schema";

export type SuggestedProfesional = {
  id: string;
  colegio: string;
  especialidad: string[];
};

/**
 * Verified, branch-matched professionals for a completed consultation
 * (issue #6). Suggestions are a live query, not precomputed/stored — there's
 * no "suggestions" table, deliberately, since the underlying data
 * (verification status, especialidad) can change after a consultation
 * completes and a stale cached list would go stale silently. No PII
 * (`dniCuit`/`matricula` stay out of this response entirely — a client
 * choosing who to refer to doesn't need those, and issue #5 already
 * confines their decryption to the admin review endpoint).
 */
export async function findSuggestedProfesionales(
  ramaDerecho: RamaDerecho,
): Promise<SuggestedProfesional[]> {
  return db
    .select({
      id: profesionales.id,
      colegio: profesionales.colegio,
      especialidad: profesionales.especialidad,
    })
    .from(profesionales)
    .where(
      and(
        eq(profesionales.estadoVerificacion, "verificado"),
        sql`${ramaDerecho} = any(${profesionales.especialidad})`,
      ),
    );
}

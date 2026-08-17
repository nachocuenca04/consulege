import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Self-service status check — issue #5 AC #3: a rejected professional can
 * still see their own status if they log in. Deliberately does NOT decrypt
 * or return dni_cuit/matricula here; a professional viewing their own
 * verification status doesn't need those back, and keeping decryption
 * confined to the admin review endpoint (which requires `motivo`) keeps the
 * PII exposure surface as small as possible.
 */
export async function GET() {
  try {
    const actor = await requireRole(["cliente", "profesional", "admin"]);

    const [row] = await db
      .select({
        id: profesionales.id,
        colegio: profesionales.colegio,
        especialidad: profesionales.especialidad,
        estadoVerificacion: profesionales.estadoVerificacion,
        verificadoEn: profesionales.verificadoEn,
        revalidaEn: profesionales.revalidaEn,
      })
      .from(profesionales)
      .where(eq(profesionales.userId, actor.userId))
      .limit(1);

    if (!row) {
      return Response.json({ error: "No tenés un registro profesional" }, { status: 404 });
    }

    return Response.json(row);
  } catch (err) {
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

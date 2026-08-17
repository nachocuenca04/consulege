import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales, ESTADOS_VERIFICACION, type EstadoVerificacion } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Admin queue listing. Deliberately does NOT select dni_cuit/matricula —
 * this is a masked list for triage (who's pending, what branch, when they
 * applied), not a PII-exposing view. No `motivo` required, since nothing
 * de-anonymizing is returned here. Full PII review happens per-record at
 * GET /api/admin/profesionales/:id, which does require one.
 */
export async function GET(request: Request) {
  try {
    const actor = await requireRole(["admin"]);

    const url = new URL(request.url);
    const estadoParam = url.searchParams.get("estado");
    if (estadoParam && !ESTADOS_VERIFICACION.includes(estadoParam as EstadoVerificacion)) {
      return Response.json(
        { error: `estado inválido. Valores permitidos: ${ESTADOS_VERIFICACION.join(", ")}` },
        { status: 400 },
      );
    }

    const columns = {
      id: profesionales.id,
      userId: profesionales.userId,
      colegio: profesionales.colegio,
      especialidad: profesionales.especialidad,
      estadoVerificacion: profesionales.estadoVerificacion,
      createdAt: profesionales.createdAt,
      revalidaEn: profesionales.revalidaEn,
    };

    const rows = estadoParam
      ? await db
          .select(columns)
          .from(profesionales)
          .where(eq(profesionales.estadoVerificacion, estadoParam as EstadoVerificacion))
      : await db.select(columns).from(profesionales);

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "list_profesionales",
      recursoTipo: "profesionales",
    });

    return Response.json({ profesionales: rows });
  } catch (err) {
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

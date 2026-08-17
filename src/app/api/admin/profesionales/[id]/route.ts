import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess, MotivoRequiredError } from "@/lib/audit";
import { decryptPii } from "@/lib/crypto/pii";
import { ERROR_INTERNO, NO_ENCONTRADO } from "@/lib/copy/common";

/**
 * Admin review of a single professional's real DNI/CUIT and matrícula —
 * needed to actually check against the Mendoza colegio's padrón. This is
 * exactly the de-anonymizing access issue #1's audit layer was built for:
 * `read_profesional_pii` requires a non-empty `motivo`, rejected before the
 * decrypted values are ever returned.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/admin/profesionales/[id]">) {
  try {
    const actor = await requireRole(["admin"]);
    const { id } = await ctx.params;
    const motivo = new URL(request.url).searchParams.get("motivo") ?? undefined;

    const [row] = await db.select().from(profesionales).where(eq(profesionales.id, id)).limit(1);
    if (!row) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "read_profesional_pii",
      recursoTipo: "profesionales",
      recursoId: id,
      motivo,
    });

    return Response.json({
      id: row.id,
      userId: row.userId,
      dniCuit: decryptPii(row.dniCuit),
      matricula: decryptPii(row.matricula),
      colegio: row.colegio,
      especialidad: row.especialidad,
      estadoVerificacion: row.estadoVerificacion,
    });
  } catch (err) {
    if (err instanceof MotivoRequiredError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

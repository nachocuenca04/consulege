import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess, MotivoRequiredError } from "@/lib/audit";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Scaffolding-only route exercising the "need to know" (`motivo`-required)
 * audit path ahead of the real resource existing. `consultas`/`profesionales`
 * land in issues #4/#5; once they do, replace this with the real
 * `read_consulta_full` / `read_profesional_pii` call sites and delete this
 * route. Kept now so issue #2's audit mechanism is testable end-to-end.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireRole(["admin"]);
    const body = await request.json().catch(() => ({}));
    const motivo: string | undefined = body?.motivo;

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "read_consulta_full",
      recursoTipo: "consultas",
      recursoId: body?.recursoId,
      motivo,
    });

    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof MotivoRequiredError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { consultas } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { ERROR_INTERNO, NO_ENCONTRADO } from "@/lib/copy/common";

/**
 * Hard-deletes a consultation (issue #7, epic DoD #5 — Ley 25.326 immediate
 * hard-delete on request). `consentimientos.consultaId` cascades at the DB
 * level (ON DELETE CASCADE), so any referrals for this consulta are removed
 * in the same statement — there's no separate cleanup step to get wrong.
 */
export async function DELETE(request: Request, ctx: RouteContext<"/api/consultas/[id]">) {
  try {
    const actor = await requireRole(["cliente"]);
    const { id } = await ctx.params;

    const [deleted] = await db
      .delete(consultas)
      .where(and(eq(consultas.id, id), eq(consultas.clienteId, actor.userId)))
      .returning({ id: consultas.id });

    if (!deleted) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "delete_consulta",
      recursoTipo: "consultas",
      recursoId: id,
    });

    return Response.json({ ok: true });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("DELETE /api/consultas/[id] failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

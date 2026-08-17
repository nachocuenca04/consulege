import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Admin-only profile listing. Not a de-anonymizing action (profiles hold
 * basic account info admin needs for support, not consultation content), so
 * no `motivo` required here — see /api/admin/audit-demo for the
 * motivo-required path.
 */
export async function GET() {
  try {
    const actor = await requireRole(["admin"]);
    const rows = await db.select().from(profiles);
    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "list_profiles",
      recursoTipo: "profiles",
    });
    return Response.json({ profiles: rows });
  } catch (err) {
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

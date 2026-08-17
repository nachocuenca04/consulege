import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { deleteAuthUser } from "@/lib/supabase/admin";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Hard-deletes the caller's own account (issue #7, epic DoD #5 — Ley 25.326
 * immediate hard-delete on request). Logged before the delete, not after —
 * once the account is gone, `profiles.id` no longer exists to attribute
 * the action to (audit_log.actorId survives via ON DELETE SET NULL, but
 * logging first keeps the actor linkage intact for this specific record).
 */
export async function DELETE() {
  try {
    const actor = await requireRole(["cliente", "profesional", "admin"]);

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "delete_account",
      recursoTipo: "profiles",
      recursoId: actor.userId,
    });

    await deleteAuthUser(actor.userId);

    return Response.json({ ok: true });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("DELETE /api/perfil failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

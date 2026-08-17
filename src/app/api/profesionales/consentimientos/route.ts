import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { listReferralsForProfesional } from "@/lib/consultas/professional-referrals";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * A professional's own incoming referrals (issue #6, AC #3). No `motivo`
 * needed here: `logAccess`'s de-anonymizing gate is admin-only by design —
 * this access is authorized by the client's own consent, not an admin
 * override.
 */
export async function GET() {
  try {
    const actor = await requireRole(["profesional"]);

    const [profesional] = await db
      .select({ id: profesionales.id })
      .from(profesionales)
      .where(eq(profesionales.userId, actor.userId))
      .limit(1);

    if (!profesional) {
      return Response.json({ error: "No tenés un registro profesional" }, { status: 404 });
    }

    const referrals = await listReferralsForProfesional(profesional.id);

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "read_referrals",
      recursoTipo: "consentimientos",
    });

    return Response.json({ referrals });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("GET /api/profesionales/consentimientos failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

import { eq, isNull, and } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Captures the user's international-transfer consent (issue #4, AC #2) —
 * sending `texto_caso` to the OpenAI API is an international transfer of
 * personal data under Ley 25.326. Idempotent: only sets the timestamp if
 * still unset, so a repeat call never overwrites the original consent time.
 */
export async function POST() {
  try {
    const actor = await requireRole(["cliente"]);

    await db
      .update(profiles)
      .set({ consentimientoTransfIntlEn: new Date() })
      .where(and(eq(profiles.id, actor.userId), isNull(profiles.consentimientoTransfIntlEn)));

    return Response.json({ ok: true });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("POST /api/perfil/consentimiento failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

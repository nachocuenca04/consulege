import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { verificarProfesionalSchema } from "@/lib/validation/profesional";
import { ERROR_INTERNO, NO_ENCONTRADO } from "@/lib/copy/common";

function defaultRevalidaEn(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 9);
  return d.toISOString().slice(0, 10);
}

/**
 * Approve/reject a pending professional registration. Only valid from
 * `pendiente` — issue #5's testing plan requires no other transitions be
 * possible (e.g. can't re-verify an already-verified or rejected record
 * through this endpoint).
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/admin/profesionales/[id]/verificar">,
) {
  try {
    const actor = await requireRole(["admin"]);
    const { id } = await ctx.params;

    const parsed = verificarProfesionalSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { aprobado, revalidaEn } = parsed.data;

    const [existing] = await db
      .select({ estadoVerificacion: profesionales.estadoVerificacion })
      .from(profesionales)
      .where(eq(profesionales.id, id))
      .limit(1);
    if (!existing) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }
    if (existing.estadoVerificacion !== "pendiente") {
      return Response.json(
        { error: `No se puede modificar un registro en estado '${existing.estadoVerificacion}'` },
        { status: 409 },
      );
    }

    const [updated] = await db
      .update(profesionales)
      .set({
        estadoVerificacion: aprobado ? "verificado" : "rechazado",
        verificadoPor: actor.userId,
        verificadoEn: new Date(),
        revalidaEn: aprobado ? (revalidaEn ?? defaultRevalidaEn()) : null,
        updatedAt: new Date(),
      })
      .where(eq(profesionales.id, id))
      .returning({ id: profesionales.id, estadoVerificacion: profesionales.estadoVerificacion });

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "verify_profesional",
      recursoTipo: "profesionales",
      recursoId: id,
      metadata: { aprobado },
    });

    return Response.json(updated);
  } catch (err) {
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

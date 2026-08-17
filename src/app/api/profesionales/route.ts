import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales, profiles } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { encryptPii } from "@/lib/crypto/pii";
import { registroProfesionalSchema } from "@/lib/validation/profesional";
import { ERROR_INTERNO } from "@/lib/copy/common";

/**
 * Self-service professional registration. Any authenticated cliente can
 * apply; the record starts as `pendiente` and isn't visible to clients
 * until an admin verifies it (issue #5). Colegio is fixed to Mendoza —
 * v1 scope, per epic #1.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireRole(["cliente"]);

    const parsed = registroProfesionalSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { dniCuit, matricula, especialidad } = parsed.data;

    const [existing] = await db
      .select({ id: profesionales.id })
      .from(profesionales)
      .where(eq(profesionales.userId, actor.userId))
      .limit(1);
    if (existing) {
      return Response.json(
        { error: "Ya existe un registro profesional para este usuario" },
        { status: 409 },
      );
    }

    const [created] = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(profesionales)
        .values({
          userId: actor.userId,
          dniCuit: encryptPii(dniCuit),
          matricula: encryptPii(matricula),
          especialidad,
        })
        .returning({ id: profesionales.id, estadoVerificacion: profesionales.estadoVerificacion });
      await tx.update(profiles).set({ role: "profesional" }).where(eq(profiles.id, actor.userId));
      return rows;
    });

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "register_profesional",
      recursoTipo: "profesionales",
      recursoId: created.id,
    });

    return Response.json(created, { status: 201 });
  } catch (err) {
    return guardResponse(err) ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

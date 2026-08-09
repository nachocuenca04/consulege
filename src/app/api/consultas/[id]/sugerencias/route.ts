import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consultas, RAMAS_DERECHO, type RamaDerecho } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { findSuggestedProfesionales } from "@/lib/consultas/directory-suggestion";

function isSupportedRama(rama: string): rama is RamaDerecho {
  return (RAMAS_DERECHO as readonly string[]).includes(rama);
}

/**
 * Verified, branch-matched professional suggestions for a consultation
 * (issue #6, AC #1 + AC #5). Works identically for `completada` and
 * `sin_fundamento` — both states always carry a real (non-fuera_de_alcance)
 * `ramaDerecho`, so there's no special-casing needed for either outcome.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/consultas/[id]/sugerencias">) {
  try {
    const actor = await requireRole(["cliente"]);
    const { id } = await ctx.params;

    const [consulta] = await db
      .select({ clienteId: consultas.clienteId, estado: consultas.estado, ramaDerecho: consultas.ramaDerecho })
      .from(consultas)
      .where(eq(consultas.id, id))
      .limit(1);

    if (!consulta || consulta.clienteId !== actor.userId) {
      return Response.json({ error: "No encontrado" }, { status: 404 });
    }

    if (
      (consulta.estado !== "completada" && consulta.estado !== "sin_fundamento") ||
      !isSupportedRama(consulta.ramaDerecho)
    ) {
      return Response.json(
        { error: "Esta consulta no tiene sugerencias de profesionales disponibles." },
        { status: 400 },
      );
    }

    const sugerencias = await findSuggestedProfesionales(consulta.ramaDerecho);
    return Response.json({ sugerencias });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("GET /api/consultas/[id]/sugerencias failed", err);
    return guarded ?? Response.json({ error: "Error interno" }, { status: 500 });
  }
}

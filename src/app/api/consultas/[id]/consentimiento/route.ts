import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { consultas, consentimientos, profesionales, RAMAS_DERECHO, type RamaDerecho } from "@/db/schema";
import { requireRole, guardResponse } from "@/lib/rbac";
import { logAccess } from "@/lib/audit";
import { consentimientoSchema } from "@/lib/validation/consentimiento";
import { scrubCaseText, PiiScrubFailedError } from "@/lib/consultas/pii-scrubber";
import { ERROR_INTERNO, NO_ENCONTRADO } from "@/lib/copy/common";

function isSupportedRama(rama: string): rama is RamaDerecho {
  return (RAMAS_DERECHO as readonly string[]).includes(rama);
}

async function loadOwnedConsulta(consultaId: string, clienteId: string) {
  const [consulta] = await db
    .select({
      id: consultas.id,
      clienteId: consultas.clienteId,
      estado: consultas.estado,
      ramaDerecho: consultas.ramaDerecho,
      textoCaso: consultas.textoCaso,
    })
    .from(consultas)
    .where(eq(consultas.id, consultaId))
    .limit(1);

  if (!consulta || consulta.clienteId !== clienteId) return null;
  if (
    (consulta.estado !== "completada" && consulta.estado !== "sin_fundamento") ||
    !isSupportedRama(consulta.ramaDerecho)
  ) {
    return null;
  }
  return consulta;
}

/**
 * Creates a referral (issue #6). Creating the row IS the client's consent
 * to share `resumenAnonimizado` with the professional — a separate PATCH
 * call is required to additionally reveal full contact info.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/consultas/[id]/consentimiento">) {
  try {
    const actor = await requireRole(["cliente"]);
    const { id } = await ctx.params;

    const parsed = consentimientoSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { profesionalId } = parsed.data;

    const consulta = await loadOwnedConsulta(id, actor.userId);
    if (!consulta) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }

    // Defense in depth — never trust a client-supplied profesionalId against
    // the suggestions list alone; re-validate server-side that it's actually
    // verified and branch-matched.
    const [profesional] = await db
      .select({ id: profesionales.id })
      .from(profesionales)
      .where(
        and(
          eq(profesionales.id, profesionalId),
          eq(profesionales.estadoVerificacion, "verificado"),
          sql`${consulta.ramaDerecho} = any(${profesionales.especialidad})`,
        ),
      )
      .limit(1);

    if (!profesional) {
      return Response.json({ error: "Profesional no disponible para esta consulta." }, { status: 400 });
    }

    const [existing] = await db
      .select({ id: consentimientos.id })
      .from(consentimientos)
      .where(and(eq(consentimientos.consultaId, id), eq(consentimientos.profesionalId, profesionalId)))
      .limit(1);

    if (existing) {
      return Response.json({ error: "Ya referiste esta consulta a este profesional." }, { status: 409 });
    }

    let resumenAnonimizado: string;
    try {
      resumenAnonimizado = await scrubCaseText(consulta.textoCaso);
    } catch (err) {
      if (err instanceof PiiScrubFailedError) {
        return Response.json({ error: err.message }, { status: 500 });
      }
      throw err;
    }

    const [row] = await db
      .insert(consentimientos)
      .values({ consultaId: id, profesionalId, resumenAnonimizado })
      .returning({ id: consentimientos.id, consentimientoOtorgado: consentimientos.consentimientoOtorgado });

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "create_referral",
      recursoTipo: "consentimientos",
      recursoId: row.id,
    });

    return Response.json(row, { status: 201 });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("POST /api/consultas/[id]/consentimiento failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

/**
 * Grants full contact-info-reveal consent for an existing referral. There is
 * no separate "decline" endpoint — declining is simply never calling this;
 * the row stays `consentimientoOtorgado = false` permanently, and the
 * professional only ever sees the anonymized summary.
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/consultas/[id]/consentimiento">) {
  try {
    const actor = await requireRole(["cliente"]);
    const { id } = await ctx.params;

    const parsed = consentimientoSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { profesionalId } = parsed.data;

    const consulta = await loadOwnedConsulta(id, actor.userId);
    if (!consulta) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }

    const [existing] = await db
      .select({ id: consentimientos.id })
      .from(consentimientos)
      .where(and(eq(consentimientos.consultaId, id), eq(consentimientos.profesionalId, profesionalId)))
      .limit(1);

    if (!existing) {
      return Response.json({ error: NO_ENCONTRADO }, { status: 404 });
    }

    const [row] = await db
      .update(consentimientos)
      .set({ consentimientoOtorgado: true, consentimientoEn: new Date() })
      .where(eq(consentimientos.id, existing.id))
      .returning({
        id: consentimientos.id,
        consentimientoOtorgado: consentimientos.consentimientoOtorgado,
        consentimientoEn: consentimientos.consentimientoEn,
      });

    await logAccess({
      actorId: actor.userId,
      actorRole: actor.role,
      accion: "grant_referral_consent",
      recursoTipo: "consentimientos",
      recursoId: row.id,
    });

    return Response.json(row);
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("PATCH /api/consultas/[id]/consentimiento failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

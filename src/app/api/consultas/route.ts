import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consultas, profiles, RAMAS_DERECHO, type RamaDerecho, type ConsultaRama } from "@/db/schema";
import { requireRole, guardResponse, type AuthedActor } from "@/lib/rbac";
import { checkRateLimit, recordRateLimitEvent } from "@/lib/rate-limit";
import { logAccess } from "@/lib/audit";
import { crearConsultaSchema } from "@/lib/validation/consultas";
import { classifyBranch } from "@/lib/consultas/branch-classifier";
import { generateResponse } from "@/lib/consultas/generate-response";
import { suggestDirectory } from "@/lib/consultas/directory-suggestion";

const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

const FUERA_DE_ALCANCE_MESSAGE =
  "Tu consulta está fuera del alcance de las ramas del derecho que cubrimos actualmente " +
  "(civil y comercial, laboral, y penal). Te recomendamos consultar directamente con un " +
  "profesional matriculado.";

const SIN_FUNDAMENTO_MESSAGE =
  "No encontramos una base normativa clara aplicable a tu caso dentro de los códigos y leyes " +
  "que cubrimos. Te recomendamos consultar directamente con un profesional matriculado.";

function isSupportedRama(rama: ConsultaRama): rama is RamaDerecho {
  return (RAMAS_DERECHO as readonly string[]).includes(rama);
}

function buildConsultationStream(actor: AuthedActor, texto: string, ramaClasificada: ConsultaRama) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      let consultaId: string | undefined;

      try {
        if (!isSupportedRama(ramaClasificada)) {
          const [row] = await db
            .insert(consultas)
            .values({
              clienteId: actor.userId,
              ramaDerecho: "fuera_de_alcance",
              textoCaso: texto,
              estado: "fuera_de_alcance",
            })
            .returning({ id: consultas.id });
          consultaId = row.id;

          await logAccess({
            actorId: actor.userId,
            actorRole: actor.role,
            accion: "create_consulta",
            recursoTipo: "consultas",
            recursoId: consultaId,
          });

          send("done", { estado: "fuera_de_alcance", mensaje: FUERA_DE_ALCANCE_MESSAGE, respuesta: null });
          return;
        }

        const [row] = await db
          .insert(consultas)
          .values({
            clienteId: actor.userId,
            ramaDerecho: ramaClasificada,
            textoCaso: texto,
            estado: "procesando",
          })
          .returning({ id: consultas.id });
        consultaId = row.id;

        send("estado", { estado: "procesando" });

        const result = await generateResponse(texto, ramaClasificada, (event) => {
          if (event.type === "token") {
            send("token", { text: event.text });
          } else {
            send("regenerando", {});
          }
        });

        await db
          .update(consultas)
          .set({ estado: result.estado, respuestaIa: result.respuestaIa })
          .where(eq(consultas.id, consultaId));

        await logAccess({
          actorId: actor.userId,
          actorRole: actor.role,
          accion: "create_consulta",
          recursoTipo: "consultas",
          recursoId: consultaId,
        });

        if (result.estado === "sin_fundamento") {
          await suggestDirectory(consultaId, ramaClasificada);
          send("done", { estado: "sin_fundamento", mensaje: SIN_FUNDAMENTO_MESSAGE, respuesta: null });
        } else {
          send("done", { estado: "completada", respuesta: result.respuestaIa });
        }
      } catch (err) {
        console.error("consulta generation failed", err);
        send("error", { message: "Ocurrió un error al generar tu consulta. Intentá nuevamente." });
        if (consultaId) {
          await db.update(consultas).set({ estado: "error" }).where(eq(consultas.id, consultaId));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function POST(request: Request) {
  try {
    const actor = await requireRole(["cliente"]);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Cuerpo de la solicitud inválido." }, { status: 400 });
    }

    const parsed = crearConsultaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { texto } = parsed.data;

    const [profile] = await db
      .select({ consentimientoTransfIntlEn: profiles.consentimientoTransfIntlEn })
      .from(profiles)
      .where(eq(profiles.id, actor.userId))
      .limit(1);

    if (!profile?.consentimientoTransfIntlEn) {
      return Response.json({ error: "CONSENT_REQUIRED" }, { status: 403 });
    }

    // Rate limit checked — and, once allowed, recorded — before any
    // OpenAI chat-completion/Whisper call. One submission = one quota unit
    // regardless of how many internal calls generation ends up taking.
    const rateLimitKey = `consulta:${actor.userId}`;
    const max = Number(process.env.RATE_LIMIT_CONSULTAS_PER_DAY ?? 5);
    const { allowed } = await checkRateLimit(rateLimitKey, { max, windowMs: RATE_LIMIT_WINDOW_MS });
    if (!allowed) {
      return Response.json(
        { error: "Alcanzaste el límite de consultas por hoy. Volvé a intentar mañana." },
        { status: 429 },
      );
    }
    await recordRateLimitEvent(rateLimitKey);

    const ramaClasificada = await classifyBranch(texto);

    return buildConsultationStream(actor, texto, ramaClasificada);
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("POST /api/consultas failed before streaming", err);
    return guarded ?? Response.json({ error: "Error interno" }, { status: 500 });
  }
}

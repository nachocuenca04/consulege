import { requireRole, guardResponse } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { transcribeAudio } from "@/lib/audio/transcribe";
import { ERROR_INTERNO } from "@/lib/copy/common";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // Whisper's own upload cap.
const ALLOWED_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
]);
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Transcribes a user's audio case description (issue #4's two-step
 * transcribe-then-confirm flow). Nothing is persisted here — the client
 * shows this text for review/editing, and only the user-confirmed version
 * reaches storage via POST /api/consultas.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireRole(["cliente"]);

    // Check-only: re-recording for accuracy shouldn't burn the day's
    // consultation quota. The real slot is consumed at submission time.
    const max = Number(process.env.RATE_LIMIT_CONSULTAS_PER_DAY ?? 5);
    const { allowed } = await checkRateLimit(`consulta:${actor.userId}`, {
      max,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (!allowed) {
      return Response.json(
        { error: "Alcanzaste el límite de consultas por hoy. Volvé a intentar mañana." },
        { status: 429 },
      );
    }

    const formData = await request.formData();
    const audio = formData.get("audio");

    if (!(audio instanceof File)) {
      return Response.json({ error: "Falta el archivo de audio." }, { status: 400 });
    }
    if (audio.size === 0) {
      return Response.json({ error: "El archivo de audio está vacío." }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return Response.json({ error: "El archivo de audio supera el tamaño máximo (25MB)." }, { status: 400 });
    }
    if (audio.type && !ALLOWED_MIME_TYPES.has(audio.type)) {
      return Response.json({ error: "Formato de audio no soportado." }, { status: 400 });
    }

    const texto = await transcribeAudio(audio);
    return Response.json({ texto });
  } catch (err) {
    const guarded = guardResponse(err);
    if (!guarded) console.error("POST /api/transcribir failed", err);
    return guarded ?? Response.json({ error: ERROR_INTERNO }, { status: 500 });
  }
}

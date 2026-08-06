import OpenAI, { toFile } from "openai";

const TRANSCRIPTION_MODEL = "whisper-1";

// Deliberately duplicated from legal-corpus/embed.ts's identical getClient()
// pattern rather than extracted to shared config — this codebase's stated
// convention is per-module ad-hoc env checks over centralized config.
let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to .env.local — needed for audio-consultation transcription (issue #4).",
    );
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

/**
 * Transcribes a user's audio case description via Whisper. Not persisted —
 * the caller (POST /api/transcribir) returns this text to the client for
 * review/editing; only the user-confirmed text ever reaches storage.
 */
export async function transcribeAudio(audio: File | Blob): Promise<string> {
  const openai = getClient();
  const file = audio instanceof File ? audio : await toFile(audio, "consulta.webm");

  const transcription = await openai.audio.transcriptions.create({
    file,
    model: TRANSCRIPTION_MODEL,
    language: "es",
  });

  return transcription.text;
}

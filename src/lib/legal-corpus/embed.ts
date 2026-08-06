import OpenAI from "openai";
import { EMBEDDING_DIMENSIONS } from "@/db/schema";

const EMBEDDING_MODEL = "text-embedding-3-small";
// Conservative batch size (OpenAI allows up to 2048 inputs/request) — keeps
// a single failed request's blast radius small and retry-friendly rather
// than re-doing thousands of embeddings over one transient error.
const MAX_BATCH_SIZE = 100;

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to .env.local — needed for both corpus ingestion (this) and, later, Whisper transcription (issue #4).",
    );
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

/**
 * Embeds a batch of texts with text-embedding-3-small (1536 dims, matching
 * EMBEDDING_DIMENSIONS in db/schema.ts — the ingestion and query-time
 * embedding calls must always use the same model, or cosine similarity
 * between them is meaningless).
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const openai = getClient();
  const results: number[][] = new Array(texts.length);

  for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
    const batch = texts.slice(i, i + MAX_BATCH_SIZE);
    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
      dimensions: EMBEDDING_DIMENSIONS,
    });
    // OpenAI does NOT guarantee response.data is in input order — each item
    // carries its own `index` precisely so callers can place it correctly.
    // Ignoring that (previously: pushing in received order) silently
    // misaligned text-to-embedding mappings whenever the API returned
    // results out of order — caught via a self-retrieval sanity check
    // against the real ingested corpus, where Art. 1's own text didn't
    // retrieve Art. 1 at all.
    for (const item of response.data) {
      results[i + item.index] = item.embedding;
    }
  }

  return results;
}

/** Embeds a single query string at retrieval time (issue #4). */
export async function embedQuery(text: string): Promise<number[]> {
  const [embedding] = await embedTexts([text]);
  return embedding;
}

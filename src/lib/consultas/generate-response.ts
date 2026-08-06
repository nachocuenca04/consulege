import type OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { getOpenAIChatClient, GENERATION_MODEL, CLASSIFIER_MODEL } from "@/lib/openai/chat-client";
import { retrieveRelevantArticles, type RetrievedChunk } from "@/lib/legal-corpus/retrieval";
import type { RamaDerecho } from "@/db/schema";
import {
  buildGenerationSystemPrompt,
  buildCitationExtractionSystemPrompt,
  RETRY_CORRECTION_MESSAGE,
  NOTA_ALCANCE,
} from "./prompts";
import { validateCitations, type ArticuloCitado, type DeclaredCitation } from "./citation-validator";

// retrieveRelevantArticles has no similarity floor by design (always returns
// topK results even at low relevance) — this is our own grounding cutoff.
// Placeholder default; calibrate empirically while authoring the golden set
// (src/lib/consultas/golden-set/).
const MIN_SIMILARITY_THRESHOLD = Number(process.env.MIN_SIMILARITY_THRESHOLD ?? 0.3);

const EXTRACT_SCHEMA_NAME = "extraer_citas";

export type GenerateResponseEvent = { type: "token"; text: string } | { type: "retry" };

export type RespuestaIa = {
  encuadre_legal: string;
  articulos_citados: ArticuloCitado[];
  texto_respuesta: string;
  nota_alcance: string;
};

export type GenerateResponseResult =
  | { estado: "completada"; respuestaIa: RespuestaIa }
  | { estado: "sin_fundamento"; respuestaIa: null };

async function streamProse(
  client: OpenAI,
  system: string,
  messages: ChatCompletionMessageParam[],
  onEvent: (event: GenerateResponseEvent) => void,
): Promise<string> {
  const stream = await client.chat.completions.create({
    model: GENERATION_MODEL,
    messages: [{ role: "system", content: system }, ...messages],
    stream: true,
  });

  let text = "";
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) {
      text += delta;
      onEvent({ type: "token", text: delta });
    }
  }
  return text;
}

async function extractCitations(
  client: OpenAI,
  proseText: string,
  retrieved: RetrievedChunk[],
): Promise<{ encuadreLegal: string; groundedCitations: ArticuloCitado[] }> {
  // All chunks retrieved for a single consultation share one codigo (v1
  // scope: one statute per rama_derecho), so only `articulo` needs an enum
  // constraint — the model structurally cannot name an article outside the
  // retrieved set.
  const articuloValues = [...new Set(retrieved.map((chunk) => chunk.articulo))];

  // A mechanical extraction task over already-generated text — doesn't need
  // GENERATION_MODEL's reasoning depth, so it uses the cheaper classifier tier.
  const completion = await client.chat.completions.create({
    model: CLASSIFIER_MODEL,
    messages: [
      { role: "system", content: buildCitationExtractionSystemPrompt() },
      { role: "user", content: proseText },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: EXTRACT_SCHEMA_NAME,
        strict: true,
        schema: {
          type: "object",
          properties: {
            encuadre_legal: {
              type: "string",
              description: "Resumen breve (1-2 oraciones) del encuadre legal del caso.",
            },
            articulos_citados: {
              type: "array",
              items: { type: "string", enum: articuloValues },
              description:
                "Números de artículo, de los recuperados, efectivamente citados o usados como fundamento en la respuesta. Lista vacía si la respuesta no fundamenta ninguna afirmación en el contexto provisto.",
            },
          },
          required: ["encuadre_legal", "articulos_citados"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = completion.choices[0]?.message.content;
  if (!content) {
    throw new Error("La extracción de citas no devolvió un resultado válido.");
  }

  const parsed = JSON.parse(content) as { encuadre_legal?: unknown; articulos_citados?: unknown };
  const encuadreLegal = typeof parsed.encuadre_legal === "string" ? parsed.encuadre_legal : "";
  const declaredArticulos = Array.isArray(parsed.articulos_citados) ? parsed.articulos_citados : [];

  const declared: DeclaredCitation[] = declaredArticulos
    .filter((value): value is string => typeof value === "string")
    .map((articulo) => ({ codigo: retrieved[0].codigo, articulo }));

  const { groundedCitations } = validateCitations(declared, retrieved);

  return { encuadreLegal, groundedCitations };
}

/**
 * Orchestrates retrieval → citation-grounded generation → validation for a
 * single consultation, streaming prose tokens live via `onEvent`. Retries
 * generation once (with corrective feedback) if the first attempt produces
 * zero grounded citations; after that, `sin_fundamento` is terminal.
 *
 * Only called for the 3 supported branches — `fuera_de_alcance` dispatch
 * happens in the route handler before this is ever invoked.
 */
export async function generateResponse(
  textoCaso: string,
  ramaDerecho: RamaDerecho,
  onEvent: (event: GenerateResponseEvent) => void,
): Promise<GenerateResponseResult> {
  const allRetrieved = await retrieveRelevantArticles(textoCaso, ramaDerecho);
  const retrieved = allRetrieved.filter((chunk) => chunk.similarity >= MIN_SIMILARITY_THRESHOLD);

  if (retrieved.length === 0) {
    return { estado: "sin_fundamento", respuestaIa: null };
  }

  const client = getOpenAIChatClient();
  const system = buildGenerationSystemPrompt(retrieved);
  const messages: ChatCompletionMessageParam[] = [{ role: "user", content: textoCaso }];

  let proseText = await streamProse(client, system, messages, onEvent);
  let { encuadreLegal, groundedCitations } = await extractCitations(client, proseText, retrieved);

  if (groundedCitations.length === 0) {
    onEvent({ type: "retry" });
    messages.push({ role: "assistant", content: proseText });
    messages.push({ role: "user", content: RETRY_CORRECTION_MESSAGE });
    proseText = await streamProse(client, system, messages, onEvent);
    ({ encuadreLegal, groundedCitations } = await extractCitations(client, proseText, retrieved));
  }

  if (groundedCitations.length === 0) {
    return { estado: "sin_fundamento", respuestaIa: null };
  }

  return {
    estado: "completada",
    respuestaIa: {
      encuadre_legal: encuadreLegal,
      articulos_citados: groundedCitations,
      texto_respuesta: proseText,
      nota_alcance: NOTA_ALCANCE,
    },
  };
}

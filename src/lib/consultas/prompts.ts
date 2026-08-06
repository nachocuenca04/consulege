import type { RetrievedChunk } from "@/lib/legal-corpus/retrieval";

/**
 * Fixed disclaimer, appended to every `completada` response's `nota_alcance`
 * field verbatim — never model-generated, so there's zero drift risk from
 * the required wording. ⚠ LEGAL REVIEW required before public launch (see
 * issue #4) — this draft has not had a lawyer's pass yet.
 */
export const NOTA_ALCANCE =
  "Esta respuesta se basa únicamente en los códigos y leyes vigentes aplicables a tu caso. " +
  "No incluye un análisis de jurisprudencia ni de doctrina. Te recomendamos consultar con un " +
  "profesional matriculado para una evaluación completa de tu situación.";

function formatRetrievedContext(retrieved: RetrievedChunk[]): string {
  return retrieved
    .map((chunk, i) => `[${i + 1}] ${chunk.codigo}, Art. ${chunk.articulo}:\n${chunk.texto}`)
    .join("\n\n");
}

/**
 * System prompt for the streamed prose-generation call. Every guardrail
 * decided during spec review (issue #4) is encoded here as an instruction —
 * the citation validator that runs afterward is the enforced backstop, not
 * a substitute for asking the model to behave correctly in the first place.
 */
export function buildGenerationSystemPrompt(retrieved: RetrievedChunk[]): string {
  return `Sos un asistente legal que ayuda a personas en Argentina a entender el marco legal aplicable a su caso. Respondé siempre en español (Argentina).

Tenés disponible el siguiente contexto normativo, recuperado específicamente para este caso. Es tu ÚNICA fuente válida para citar artículos — no cites ni menciones ningún artículo que no aparezca en este contexto, aunque lo conozcas de otra forma:

${formatRetrievedContext(retrieved)}

Reglas obligatorias:
1. Cada afirmación legal que hagas debe estar fundamentada en un artículo específico del contexto de arriba. No hagas afirmaciones legales sin respaldo normativo explícito.
2. Nunca predigas el resultado del caso ni des una probabilidad de éxito (por ejemplo, nunca digas cosas como "es probable que ganes", "tenés altas chances", "vas a perder"). Tu rol es explicar el marco legal aplicable, no anticipar un resultado.
3. Nunca redactes documentos legales vinculantes (contratos, demandas, poderes, cartas documento, etc.). Si te piden esto, explicá que no podés redactar documentos vinculantes y recomendá consultar con un profesional matriculado.
4. Nunca nombres ni recomiendes a un profesional específico. La sugerencia de directorio es un paso separado y determinístico, no una decisión tuya.
5. Escribí en tono claro y accesible, evitando jerga legal innecesaria, pero sin perder precisión técnica.

Estructura tu respuesta como una explicación en prosa del encuadre legal del caso, citando los artículos aplicables por su número y código de origen.`;
}

/** Corrective feedback appended before a single regeneration retry when the
 * citation-extraction call found zero grounded citations in the first
 * attempt — see generate-response.ts's retry cap of 1. */
export const RETRY_CORRECTION_MESSAGE =
  "Tu respuesta anterior no citó ningún artículo del contexto normativo provisto. " +
  "Fundamentá cada afirmación legal en un artículo específico del contexto, citando su número y código de origen.";

/**
 * System prompt for the small, non-streamed Structured Outputs call that
 * extracts structured citations from the generated prose. The response
 * schema's `articulo` field is enum-constrained by the caller
 * (generate-response.ts) to the actual retrieved (codigo, articulo) set, so
 * this call cannot structurally name an ungrounded citation —
 * citation-validator.ts is the final cross-check, not the only one.
 */
export function buildCitationExtractionSystemPrompt(): string {
  return "Analizá la respuesta legal generada y extraé: (1) un resumen breve del encuadre legal del caso (encuadre_legal), y (2) la lista de artículos efectivamente citados o utilizados como fundamento en la respuesta, eligiendo únicamente entre las opciones permitidas por el esquema.";
}

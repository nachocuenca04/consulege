import { getOpenAIChatClient, GENERATION_MODEL } from "@/lib/openai/chat-client";

export class PiiScrubFailedError extends Error {
  constructor() {
    super("No pudimos generar un resumen seguro para esta consulta.");
    this.name = "PiiScrubFailedError";
  }
}

const SYSTEM_PROMPT =
  "Sos un asistente que redacta resúmenes breves y neutrales de casos legales para referirlos a un " +
  "profesional matriculado, en español (Argentina). El profesional NO debe poder identificar a ninguna " +
  "persona a partir de tu resumen.\n\n" +
  "Reglas obligatorias:\n" +
  "1. Nunca incluyas nombres propios de ninguna persona (cliente, familiares, vecinos, empleadores, " +
  "contrapartes, testigos), aunque aparezcan en el texto original.\n" +
  "2. Nunca incluyas direcciones, números de teléfono, emails, números de DNI/CUIT, ni nombres de " +
  "empresas o empleadores específicos.\n" +
  "3. Describí el asunto legal en términos generales (tipo de conflicto, hechos relevantes para el " +
  "encuadre legal, plazos aproximados como 'hace unos meses') sin ningún dato identificatorio.\n" +
  "4. El resumen debe tener entre 2 y 4 oraciones, enfocado en la sustancia legal del caso.\n\n" +
  "Respondé solo con el resumen, sin ningún otro texto.";

const RETRY_CORRECTION_MESSAGE =
  "Tu resumen anterior todavía contenía información identificatoria (un nombre, dirección, teléfono, " +
  "email, u otro dato personal). Reescribilo eliminando por completo cualquier dato que pueda identificar " +
  "a una persona.";

// Structured PII patterns as a hard backstop, independent of the model's
// instruction-following — mirrors generate-response.ts's citation
// validator (LLM does the work, a deterministic check backs it up). Names
// and addresses have no reliable regex signature, so the primary defense
// against those is the prompt itself (see the unit vs integration test
// split in pii-scrubber.test.ts / pii-scrubber.integration.test.ts); this
// backstop specifically catches structured tokens (phone/DNI-shaped digit
// runs, emails) the model might accidentally leave in verbatim.
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
// Digit runs with common phone/DNI separators (space, dash, dot, parens).
// Filtered to 6+ actual digits so short numbers like article references
// ("art. 1219") never trip it.
const DIGIT_RUN_PATTERN = /\d[\d\s\-().]{4,}\d/g;

export function findSuspiciousPatterns(text: string): string[] {
  const emails = text.match(EMAIL_PATTERN) ?? [];
  const digitRuns = (text.match(DIGIT_RUN_PATTERN) ?? []).filter(
    (candidate) => candidate.replace(/\D/g, "").length >= 6,
  );
  return [...emails, ...digitRuns];
}

async function generateSummary(textoCaso: string, correction?: string): Promise<string> {
  const client = getOpenAIChatClient();
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: textoCaso },
  ];
  if (correction) {
    messages.push({ role: "user", content: correction });
  }

  const completion = await client.chat.completions.create({
    model: GENERATION_MODEL,
    messages,
  });

  return completion.choices[0]?.message.content?.trim() ?? "";
}

/**
 * Generates a PII-scrubbed case summary for a referral (issue #6). One
 * retry with corrective feedback if the structured-PII backstop finds a
 * leftover pattern; throws PiiScrubFailedError if it still fails after
 * retry rather than ever persisting or displaying a flagged summary.
 */
export async function scrubCaseText(textoCaso: string): Promise<string> {
  let summary = await generateSummary(textoCaso);

  if (findSuspiciousPatterns(summary).length > 0) {
    summary = await generateSummary(textoCaso, RETRY_CORRECTION_MESSAGE);
  }

  if (findSuspiciousPatterns(summary).length > 0) {
    throw new PiiScrubFailedError();
  }

  return summary;
}

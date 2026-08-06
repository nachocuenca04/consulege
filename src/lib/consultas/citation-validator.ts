import type { RetrievedChunk } from "@/lib/legal-corpus/retrieval";

export type DeclaredCitation = { codigo: string; articulo: string };
export type ArticuloCitado = { codigo: string; articulo: string; texto: string };

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Cross-references a model's declared citations against what was actually
 * retrieved for this consultation. Pure and synchronous — no I/O — so a
 * citation can never be trusted just because the model said it, only because
 * it matches a chunk retrieval actually returned.
 *
 * `texto` in the result always comes from `retrieved`, never from the
 * model's own output, so displayed citation text can't drift from the
 * corpus even if the model paraphrases it.
 */
export function validateCitations(
  declared: DeclaredCitation[],
  retrieved: RetrievedChunk[],
): { groundedCitations: ArticuloCitado[] } {
  const retrievedByKey = new Map<string, RetrievedChunk>();
  for (const chunk of retrieved) {
    retrievedByKey.set(`${normalize(chunk.codigo)}::${normalize(chunk.articulo)}`, chunk);
  }

  const groundedCitations: ArticuloCitado[] = [];
  const seen = new Set<string>();

  for (const citation of declared) {
    const key = `${normalize(citation.codigo)}::${normalize(citation.articulo)}`;
    if (seen.has(key)) continue;
    const match = retrievedByKey.get(key);
    if (!match) continue;
    seen.add(key);
    groundedCitations.push({ codigo: match.codigo, articulo: match.articulo, texto: match.texto });
  }

  return { groundedCitations };
}

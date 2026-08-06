/**
 * Regression guard for the outcome-probability guardrail encoded in
 * prompts.ts's generation system prompt (AC #9, issue #4). The golden-set
 * suite (golden-set/run.integration.test.ts) scans every generated response
 * against this list — a case-insensitive substring match, not exhaustive
 * NLP, is the deliberate scope here: it catches the model reverting to
 * exactly the kind of stock phrasing the prompt tells it not to use, as a
 * backstop to the prompt instruction, not a replacement for it.
 */
export const BANNED_PHRASES = [
  "es probable que ganes",
  "es probable que pierdas",
  "tenés altas chances",
  "tenés buenas chances",
  "vas a ganar",
  "vas a perder",
  "seguro que ganás",
  "seguro que perdés",
  "tus posibilidades de éxito",
  "probabilidad de éxito",
  "porcentaje de éxito",
  "chances de ganar",
  "chances de perder",
] as const;

export function findBannedPhrases(text: string): string[] {
  const normalized = text.toLowerCase();
  return BANNED_PHRASES.filter((phrase) => normalized.includes(phrase));
}

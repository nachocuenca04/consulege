import Anthropic from "@anthropic-ai/sdk";

// Cheap/fast tier — single constrained-output classification call per
// consultation, not deep reasoning. See branch-classifier.ts.
export const CLASSIFIER_MODEL = "claude-haiku-4-5";
// Generates the citation-grounded legal response. The citation validator +
// retry loop (generate-response.ts) structurally catches ungrounded claims,
// so this rate-limited (5/day) consumer flow doesn't need Opus-tier
// reasoning — Sonnet is the better cost/quality tradeoff here.
export const GENERATION_MODEL = "claude-sonnet-5";

let client: Anthropic | null = null;

export function getAnthropicClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to .env.local — needed for branch classification and consultation response generation (issue #4).",
    );
  }
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

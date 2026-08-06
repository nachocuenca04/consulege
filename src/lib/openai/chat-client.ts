import OpenAI from "openai";

// Cheap/fast tier — single structured-output call per consultation for
// branch classification and citation extraction, not deep reasoning. See
// branch-classifier.ts and generate-response.ts.
export const CLASSIFIER_MODEL = "gpt-5.4-mini";
// Generates the citation-grounded legal response. Structured Outputs'
// citation-extraction step (generate-response.ts) plus the independent
// citation-validator cross-check structurally catch ungrounded claims, so
// this rate-limited (5/day) consumer flow doesn't need the top reasoning
// tier — gpt-5.5 is the better cost/quality tradeoff here.
export const GENERATION_MODEL = "gpt-5.5";

// Deliberately duplicated from legal-corpus/embed.ts's and audio/transcribe.ts's
// identical getClient() pattern rather than extracted to shared config — this
// codebase's stated convention is per-module ad-hoc env checks over
// centralized config.
let client: OpenAI | null = null;

export function getOpenAIChatClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to .env.local — needed for branch classification and consultation response generation (issue #4).",
    );
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

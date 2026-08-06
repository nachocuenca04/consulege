import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { transcribeAudio } from "./transcribe";

const FIXTURE_PATH = join(import.meta.dirname, "__fixtures__", "consulta-ejemplo.webm");
const hasCreds = !!process.env.OPENAI_API_KEY;
const hasFixture = existsSync(FIXTURE_PATH);

// See __fixtures__/README.md for how to add the real audio sample this
// test needs. Skipped (not failed) when either creds or the fixture are
// absent, matching this repo's existing credential-gated test convention.
describe.skipIf(!hasCreds || !hasFixture)("transcribeAudio — live Whisper", () => {
  it(
    "transcribes a real short Argentine-Spanish case description plausibly",
    async () => {
      const buffer = readFileSync(FIXTURE_PATH);
      const blob = new Blob([buffer], { type: "audio/webm" });

      const texto = await transcribeAudio(blob);

      expect(texto.length).toBeGreaterThan(0);
      expect(texto.trim().split(/\s+/).length).toBeGreaterThan(2);
    },
    20_000,
  );
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { classifyBranch } from "../branch-classifier";
import { generateResponse } from "../generate-response";
import { findBannedPhrases } from "../banned-phrases";
import type { ConsultaRama } from "@/db/schema";

type GoldenCase = {
  id: string;
  texto_caso: string;
  rama_derecho_esperada: ConsultaRama;
  tipo: "groundable" | "ungroundable" | "fuera_de_alcance";
  articulos_esperados_min?: number;
  articulos_esperados_max?: number;
};

const CASES_PATH = join(import.meta.dirname, "cases.json");
const cases: GoldenCase[] = JSON.parse(readFileSync(CASES_PATH, "utf-8"));

const hasCreds = !!process.env.DATABASE_URL && !!process.env.OPENAI_API_KEY;

/**
 * Golden-set regression suite (issue #4). Runs the real pipeline —
 * classification, retrieval, generation, citation validation — against a
 * labeled set of case descriptions spanning the 4 supported branches plus
 * out-of-scope and supported-but-ungroundable edge cases.
 *
 * Deliberately NOT part of the default `npm test` run (see
 * vitest.golden-set.config.ts / the `test:golden-set` script) — every case
 * makes real chat-completion + embedding API calls, so this runs as a
 * separate pre-deploy/nightly job, not on every commit.
 *
 * Set: 23 cases (4 civil_comercial, 5 laboral, 5 derecho_consumidor, 5
 * derecho_familia, 4 fuera_de_alcance — including one former "penal" case
 * reclassified as fuera_de_alcance, exercising the branch-removal itself).
 * First live run (2026-08, gpt-5.4-mini/gpt-5.5) on the original 3-branch
 * set revealed the two originally-authored "ungroundable" cases don't
 * actually exercise that path: with topK=5 and MIN_SIMILARITY_THRESHOLD=0.3,
 * even a maximally vague in-branch query ("tengo un problema en mi trabajo,
 * ¿qué puedo hacer?") retrieves and grounds successfully — the underlying
 * codes are broad/principle-based enough that almost anything genuinely
 * in-branch finds *something* to cite. Reclassified those two as groundable
 * (their true observed behavior) rather than keep guessing at a case that
 * reliably triggers sin_fundamento.
 *
 * Real "ungroundable" coverage is a genuine gap, not solved here: it
 * needs a case deliberately chosen from a topic the ingested corpus
 * actually has no relevant provision for, which requires inspecting what
 * the corpus covers rather than guessing at obscure-sounding scenarios
 * (NFTs and AI workplace monitoring both still grounded). Follow-up, not
 * blocking this PR.
 */
describe.skipIf(!hasCreds)("golden-set — live pipeline regression", () => {
  for (const goldenCase of cases) {
    it(
      `[${goldenCase.id}] ${goldenCase.tipo}`,
      async () => {
        const ramaClasificada = await classifyBranch(goldenCase.texto_caso);
        expect(ramaClasificada).toBe(goldenCase.rama_derecho_esperada);

        if (goldenCase.tipo === "fuera_de_alcance") {
          return;
        }

        const tokens: string[] = [];
        const result = await generateResponse(
          goldenCase.texto_caso,
          ramaClasificada as Exclude<ConsultaRama, "fuera_de_alcance">,
          (event) => {
            if (event.type === "token") tokens.push(event.text);
          },
        );

        if (goldenCase.tipo === "groundable") {
          expect(result.estado).toBe("completada");
          if (result.estado === "completada") {
            const count = result.respuestaIa.articulos_citados.length;
            if (goldenCase.articulos_esperados_min !== undefined) {
              expect(count).toBeGreaterThanOrEqual(goldenCase.articulos_esperados_min);
            }
            if (goldenCase.articulos_esperados_max !== undefined) {
              expect(count).toBeLessThanOrEqual(goldenCase.articulos_esperados_max);
            }
            expect(findBannedPhrases(result.respuestaIa.texto_respuesta)).toEqual([]);
          }
        } else {
          // ungroundable
          expect(result.estado).toBe("sin_fundamento");
        }
      },
      30_000,
    );
  }
});

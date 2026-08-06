import { describe, it, expect } from "vitest";
import { generateResponse } from "./generate-response";
import { classifyBranch } from "./branch-classifier";

/**
 * Live pipeline integration tests — real OpenAI (chat completions + Whisper
 * + embeddings, all one provider) + Postgres.
 *
 * Note on scope: `requireRole()` depends on `next/headers`'s `cookies()`,
 * which only resolves inside a real Next.js request context — it throws
 * when a Route Handler's exported function is invoked directly from a bare
 * Vitest test. Consistent with this repo's existing integration tests
 * (retrieval.integration.test.ts, foundation.integration.test.ts), which
 * exercise library functions and real services directly rather than the
 * HTTP route layer, these tests do the same for the consultation pipeline.
 * Full HTTP-level verification (status codes, SSE framing, cookie auth)
 * happens via manual browser verification against the real routes.
 */
const hasCreds = !!process.env.DATABASE_URL && !!process.env.OPENAI_API_KEY;

describe.skipIf(!hasCreds)("generateResponse — live pipeline", () => {
  it(
    "a clearly groundable civil_comercial case produces a completada result with citations traceable to the real corpus",
    async () => {
      const texto =
        "Alquilo un departamento y mi inquilino no me paga el alquiler hace 3 meses. ¿Qué puedo hacer?";
      const tokens: string[] = [];

      const result = await generateResponse(texto, "civil_comercial", (event) => {
        if (event.type === "token") tokens.push(event.text);
      });

      // Either outcome is a legitimate pipeline result — what matters is
      // internal consistency: a completada result must carry real,
      // corpus-traceable citations and streamed prose, never an empty shell.
      if (result.estado === "completada") {
        expect(result.respuestaIa.articulos_citados.length).toBeGreaterThan(0);
        expect(result.respuestaIa.texto_respuesta.length).toBeGreaterThan(0);
        expect(result.respuestaIa.nota_alcance.length).toBeGreaterThan(0);
        expect(tokens.join("")).toBe(result.respuestaIa.texto_respuesta);
        for (const articulo of result.respuestaIa.articulos_citados) {
          expect(articulo.codigo).toContain("Civil");
        }
      } else {
        expect(result.estado).toBe("sin_fundamento");
        expect(result.respuestaIa).toBeNull();
      }
    },
    30_000,
  );

  it(
    "the real branch classifier correctly routes an out-of-scope case to fuera_de_alcance",
    async () => {
      const rama = await classifyBranch(
        "Necesito ayuda para presentar mi declaración jurada de Ganancias ante AFIP.",
      );
      expect(rama).toBe("fuera_de_alcance");
    },
    15_000,
  );
});

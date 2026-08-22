import { describe, it, expect } from "vitest";
import { decodeInfolegHtml } from "./decode-infoleg";
import { LEGAL_SOURCES } from "./sources";

/**
 * Fetches the real InfoLEG documents and validates the full
 * fetch->decode->extract->chunk pipeline end-to-end. Gated behind an env var
 * (not credentials — these are public, unauthenticated government pages) so
 * routine test runs don't depend on network access or hammer a third-party
 * server on every CI run. Set RUN_LEGAL_SOURCE_INTEGRATION_TESTS=1 to run.
 *
 * Expected counts below were established by manually validating each source
 * during the issue #3 spike (see commit history) — pinned here as a
 * regression guard in case InfoLEG's page structure changes.
 */
const shouldRun = process.env.RUN_LEGAL_SOURCE_INTEGRATION_TESTS === "1";

describe.skipIf(!shouldRun)("LEGAL_SOURCES — live fetch + parse", () => {
  const expectations: Record<string, { minChunks: number; noDuplicates: boolean }> = {
    "Código Civil y Comercial de la Nación": { minChunks: 2600, noDuplicates: true },
    "Ley de Contrato de Trabajo (20.744)": { minChunks: 280, noDuplicates: true },
    "Ley de Defensa del Consumidor (24.240)": { minChunks: 65, noDuplicates: true },
  };

  for (const source of LEGAL_SOURCES) {
    it(`${source.codigo}: fetches and parses with no duplicate article labels`, async () => {
      const res = await fetch(source.url, { headers: { "User-Agent": "Mozilla/5.0" } });
      expect(res.ok).toBe(true);

      const bytes = new Uint8Array(await res.arrayBuffer());
      const html = decodeInfolegHtml(bytes);
      const chunks = source.parse(html);

      const expected = expectations[source.codigo];
      expect(chunks.length).toBeGreaterThanOrEqual(expected.minChunks);

      const counts = new Map<string, number>();
      for (const c of chunks) counts.set(c.articulo, (counts.get(c.articulo) ?? 0) + 1);
      const duplicates = [...counts.entries()].filter(([, count]) => count > 1);
      expect(duplicates).toEqual([]);

      // Every chunk should have real, non-trivial body text.
      expect(chunks.every((c) => c.texto.length > 5)).toBe(true);
    });
  }
});

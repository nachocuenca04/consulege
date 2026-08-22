import { describe, it, expect } from "vitest";
import { retrieveRelevantArticles } from "./retrieval";

/**
 * Live retrieval sanity checks against the real ingested corpus. Gated on
 * DATABASE_URL + OPENAI_API_KEY (needs both a populated corpus and a real
 * embedding call for the query).
 *
 * Deliberately does NOT assert that vague natural-language fact patterns
 * retrieve a specific "correct" article — that's a subjective evaluation
 * problem needing a real labeled golden set (issue #4's job, 30-50 cases
 * across the 3 branches). What's testable here without that: the mechanism
 * itself — self-retrieval (a known article's own text should retrieve
 * itself, near-perfectly) and branch filtering (never returns the wrong
 * rama_derecho).
 */
const hasCreds = !!process.env.DATABASE_URL && !!process.env.OPENAI_API_KEY;

describe.skipIf(!hasCreds)("retrieveRelevantArticles — live corpus", () => {
  it("retrieves an article using its own exact stored text as the query (embedding round-trip sanity check)", async () => {
    // Fetched dynamically, not hardcoded — a hand-copied approximation of
    // Art. 1's text (missing a clause, different whitespace) previously
    // caused this test to fail non-deterministically-looking, since a
    // paraphrase isn't guaranteed to embed identically to the source. The
    // exact stored text always should (similarity ~1.0), which is the
    // actual thing worth asserting here.
    const { db } = await import("@/db");
    const { legalCorpusChunks } = await import("@/db/schema");
    const { eq, and } = await import("drizzle-orm");
    const [art1] = await db
      .select()
      .from(legalCorpusChunks)
      .where(and(eq(legalCorpusChunks.codigo, "Código Civil y Comercial de la Nación"), eq(legalCorpusChunks.articulo, "Art. 1")));
    expect(art1).toBeDefined();

    const results = await retrieveRelevantArticles(art1.texto, "civil_comercial", 3);

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].articulo).toBe("Art. 1");
    expect(results[0].similarity).toBeGreaterThan(0.99);
  });

  it("never returns articles from a different rama_derecho than requested", async () => {
    const results = await retrieveRelevantArticles(
      "despido sin causa, indemnización",
      "laboral",
      5,
    );
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.codigo === "Ley de Contrato de Trabajo (20.744)")).toBe(true);
  });

  it("returns results in descending similarity order", async () => {
    const results = await retrieveRelevantArticles("contrato de compraventa", "civil_comercial", 5);
    for (let i = 1; i < results.length; i++) {
      expect(results[i].similarity).toBeLessThanOrEqual(results[i - 1].similarity);
    }
  });

  it("returns the full requested topK when the branch has enough rows — regression guard for the ivfflat undercounting bug", async () => {
    // Root-caused during ingestion verification: an ivfflat index on
    // `embedding`, combined with the rama_derecho WHERE filter, silently
    // returned 5 rows for a topK=20 request against a branch with hundreds
    // of rows (originally caught against Código Penal, since removed from
    // the supported branches — see the branch-swap migration) — ivfflat
    // only scans a small number of clusters by default (probes=1) and
    // filters after, so genuinely matching rows outside the probed
    // clusters were dropped rather than returned. Fixed by removing the
    // index (corpus is ~3,300 rows total — too small to need approximate
    // search; a plain sequential scan is exact and fast enough). This test
    // would have caught it immediately.
    const results = await retrieveRelevantArticles(
      "responsabilidad civil por daños causados a otra persona",
      "civil_comercial",
      20,
    );
    expect(results).toHaveLength(20);
  });
});

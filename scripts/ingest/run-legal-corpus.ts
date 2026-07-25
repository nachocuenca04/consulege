/**
 * Ingests all v1 legal sources into legal_corpus_chunks: fetch -> decode
 * (Windows-1252, not naive Latin-1 — see decode-infoleg.ts) -> extract
 * substantive range -> chunk by article -> embed -> write.
 *
 * Idempotent per source: deletes existing rows for that `codigo` inside a
 * transaction before inserting the freshly parsed set, so a re-run (source
 * text changed, chunker improved) never leaves stale + new rows mixed
 * together for the same document.
 *
 * Usage: npm run db:ingest-corpus [-- --only "Código Penal de la Nación"]
 */
// Env vars are loaded via `node --env-file=.env.local` (see the
// db:ingest-corpus script in package.json), not a dotenv import here —
// static imports are hoisted above any interleaved code in ESM, so `@/db`'s
// top-level DATABASE_URL check would run before a same-file dotenv call
// ever executed.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { legalCorpusChunks } from "@/db/schema";
import { decodeInfolegHtml } from "@/lib/legal-corpus/decode-infoleg";
import { embedTexts } from "@/lib/legal-corpus/embed";
import { LEGAL_SOURCES } from "@/lib/legal-corpus/sources";

async function ingestSource(source: (typeof LEGAL_SOURCES)[number]) {
  console.log(`\n=== ${source.codigo} ===`);

  console.log(`Fetching ${source.url}`);
  const res = await fetch(source.url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`Fetch failed: ${res.status} ${res.statusText} (${source.url})`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const html = decodeInfolegHtml(bytes);

  const chunks = source.parse(html);
  console.log(`Parsed ${chunks.length} chunks`);
  if (chunks.length === 0) {
    throw new Error(
      `Zero chunks extracted for ${source.codigo} — boundary markers or parser likely stale against a document structure change. Refusing to write an empty corpus over existing data.`,
    );
  }

  console.log(`Embedding ${chunks.length} chunks (text-embedding-3-small)...`);
  const embeddings = await embedTexts(chunks.map((c) => c.texto));

  await db.transaction(async (tx) => {
    await tx.delete(legalCorpusChunks).where(eq(legalCorpusChunks.codigo, source.codigo));
    await tx.insert(legalCorpusChunks).values(
      chunks.map((chunk, i) => ({
        codigo: source.codigo,
        articulo: chunk.articulo,
        ramaDerecho: source.ramaDerecho,
        texto: chunk.texto,
        fuenteUrl: source.url,
        embedding: embeddings[i],
      })),
    );
  });

  console.log(`Wrote ${chunks.length} rows for ${source.codigo}`);
}

async function main() {
  const onlyFlagIndex = process.argv.indexOf("--only");
  const only = onlyFlagIndex !== -1 ? process.argv[onlyFlagIndex + 1] : undefined;
  const sources = only ? LEGAL_SOURCES.filter((s) => s.codigo === only) : LEGAL_SOURCES;

  if (only && sources.length === 0) {
    console.error(
      `--only "${only}" matched no source. Available: ${LEGAL_SOURCES.map((s) => s.codigo).join(", ")}`,
    );
    process.exit(1);
  }

  for (const source of sources) {
    await ingestSource(source);
  }

  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("\nIngestion failed:", err);
  process.exit(1);
});

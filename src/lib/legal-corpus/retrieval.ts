import { sql } from "drizzle-orm";
import { db } from "@/db";
import { legalCorpusChunks, type RamaDerecho } from "@/db/schema";
import { embedQuery } from "./embed";

export type RetrievedChunk = {
  codigo: string;
  articulo: string;
  texto: string;
  fuenteUrl: string;
  similarity: number;
};

/**
 * Top-k retrieval by cosine similarity, filtered to the detected branch —
 * issue #4's citation validator only trusts articles that came back from
 * here, so a response can never cite something outside what was actually
 * retrieved.
 */
export async function retrieveRelevantArticles(
  query: string,
  ramaDerecho: RamaDerecho,
  topK = 5,
): Promise<RetrievedChunk[]> {
  const queryEmbedding = await embedQuery(query);
  // pgvector's own array literal syntax, not a parameterized array — the
  // driver has no native vector type, so this is passed as a cast string.
  const embeddingLiteral = `[${queryEmbedding.join(",")}]`;

  const rows = await db
    .select({
      codigo: legalCorpusChunks.codigo,
      articulo: legalCorpusChunks.articulo,
      texto: legalCorpusChunks.texto,
      fuenteUrl: legalCorpusChunks.fuenteUrl,
      // Cosine distance (<=>) ranges 0 (identical) to 2 (opposite);
      // similarity = 1 - distance, so higher is more relevant.
      similarity: sql<number>`1 - (${legalCorpusChunks.embedding} <=> ${embeddingLiteral}::vector)`,
    })
    .from(legalCorpusChunks)
    .where(sql`${legalCorpusChunks.ramaDerecho} = ${ramaDerecho}`)
    .orderBy(sql`${legalCorpusChunks.embedding} <=> ${embeddingLiteral}::vector`)
    .limit(topK);

  return rows;
}

-- pgvector isn't enabled by default; drizzle-kit doesn't know to add this
-- since it's an extension, not a table it generates DDL for.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "legal_corpus_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text NOT NULL,
	"articulo" text NOT NULL,
	"rama_derecho" text NOT NULL,
	"texto" text NOT NULL,
	"fuente_url" text NOT NULL,
	"embedding" vector(1536),
	"ingested_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Defense-in-depth, consistent with profiles.role: Drizzle's `{ enum }` is
-- TS-only, not a DB constraint.
ALTER TABLE "legal_corpus_chunks" ADD CONSTRAINT "legal_corpus_chunks_rama_derecho_check" CHECK ("rama_derecho" IN ('civil_comercial', 'laboral', 'penal'));
--> statement-breakpoint
-- Not sensitive data (public legal text, no PII), but RLS on by default
-- with no client policies keeps it consistent with every other table here:
-- read only by trusted server code via the privileged connection, never
-- directly by an authenticated user's browser session.
ALTER TABLE "legal_corpus_chunks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- No approximate-nearest-neighbor index (ivfflat/hnsw) on `embedding` —
-- deliberately. The original two-step history (add an ivfflat index, then
-- drop it) is consolidated into this single migration during the #9/#10
-- merge, since a fresh environment should never transiently create the
-- known-bad index at all: it silently returned far fewer rows than
-- requested (5 instead of the requested 20) when combined with a
-- rama_derecho filter, because ivfflat only scans a small number of index
-- clusters by default (probes=1) and filters *after*, so genuinely
-- matching rows outside the probed clusters were dropped rather than
-- returned. Caught via a live retrieval test that requested top-20 and got
-- 5. At this corpus's scale (~3,300 rows total, not millions), a plain
-- sequential scan is both fast enough and — the part that actually
-- matters here — exact, not approximate. Revisit only if the corpus grows
-- by orders of magnitude.

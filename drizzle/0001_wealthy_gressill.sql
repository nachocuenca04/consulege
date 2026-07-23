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
CREATE INDEX "legal_corpus_chunks_embedding_idx" ON "legal_corpus_chunks" USING ivfflat ("embedding" vector_cosine_ops);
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
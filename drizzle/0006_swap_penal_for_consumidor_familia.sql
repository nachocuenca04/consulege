-- Removes "penal" as a supported branch (liability risk — criminal law
-- consequences are more severe and legal representation is typically
-- mandatory there) and adds "derecho_consumidor" and "derecho_familia".
--
-- Drop the old CHECK constraints first: they don't yet allow the new branch
-- values, so the re-tagging UPDATEs below would fail against them.
ALTER TABLE "legal_corpus_chunks" DROP CONSTRAINT "legal_corpus_chunks_rama_derecho_check";
--> statement-breakpoint
ALTER TABLE "consultas" DROP CONSTRAINT "consultas_rama_derecho_check";
--> statement-breakpoint
ALTER TABLE "profesionales" DROP CONSTRAINT "profesionales_especialidad_valid_check";
--> statement-breakpoint
-- Re-tag CCyC family-law articles (Libro Segundo, "Relaciones de Familia",
-- arts. 401-723 — the official book boundary, confirmed against the live
-- corpus: exactly 323 chunks) into derecho_familia. Embeddings are
-- unaffected — they're derived from article text, not the branch tag — so
-- this is a pure re-tag, not a re-ingestion.
UPDATE "legal_corpus_chunks"
SET "rama_derecho" = 'derecho_familia'
WHERE "rama_derecho" = 'civil_comercial'
  AND "codigo" = 'Código Civil y Comercial de la Nación'
  AND (regexp_match("articulo", '(\d+)'))[1]::int BETWEEN 401 AND 723;
--> statement-breakpoint
-- Re-tag CCyC consumer-contract articles (Título III, "Contratos de
-- Consumo", arts. 1092-1122 — 31 chunks) into derecho_consumidor, alongside
-- the freshly-ingested Ley de Defensa del Consumidor (24.240) — see
-- scripts/ingest/run-legal-corpus.ts --only "Ley de Defensa del Consumidor (24.240)".
-- Argentine consumer law spans both the special law and these Code
-- provisions, so both sources feed this branch.
UPDATE "legal_corpus_chunks"
SET "rama_derecho" = 'derecho_consumidor'
WHERE "rama_derecho" = 'civil_comercial'
  AND "codigo" = 'Código Civil y Comercial de la Nación'
  AND (regexp_match("articulo", '(\d+)'))[1]::int BETWEEN 1092 AND 1122;
--> statement-breakpoint
-- No live profesionales or consultas referenced 'penal' at the time of this
-- migration (verified directly against the DB beforehand), so this is a
-- clean removal with no user-facing data to migrate — only the corpus rows.
DELETE FROM "legal_corpus_chunks" WHERE "rama_derecho" = 'penal';
--> statement-breakpoint
-- Re-add the CHECK constraints, narrowed/widened to the new 4-branch
-- taxonomy: civil_comercial, laboral, derecho_consumidor, derecho_familia.
ALTER TABLE "legal_corpus_chunks" ADD CONSTRAINT "legal_corpus_chunks_rama_derecho_check" CHECK ("rama_derecho" IN ('civil_comercial', 'laboral', 'derecho_consumidor', 'derecho_familia'));
--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_rama_derecho_check" CHECK ("rama_derecho" IN ('civil_comercial', 'laboral', 'derecho_consumidor', 'derecho_familia', 'fuera_de_alcance'));
--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_especialidad_valid_check" CHECK ("especialidad" <@ ARRAY['civil_comercial','laboral','derecho_consumidor','derecho_familia']::text[]);

import { pgTable, uuid, text, timestamp, jsonb, vector, index } from "drizzle-orm/pg-core";

/** Matches OpenAI's text-embedding-3-small output dimension. */
export const EMBEDDING_DIMENSIONS = 1536;

export const RAMAS_DERECHO = ["civil_comercial", "laboral", "penal"] as const;
export type RamaDerecho = (typeof RAMAS_DERECHO)[number];

/**
 * `profiles.id` is a FK to Supabase's `auth.users(id)` (added via raw SQL in
 * the migration, not here — `auth` is a Supabase-managed schema, not ours to
 * generate DDL for). Identity fields Supabase already owns (email, password)
 * stay in `auth.users`; this table only holds what we need beyond that.
 */
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  nombre: text("nombre").notNull(),
  role: text("role", { enum: ["cliente", "profesional", "admin"] })
    .notNull()
    .default("cliente"),
  consentimientoTransfIntlEn: timestamp("consentimiento_transf_intl_en", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => profiles.id),
  accion: text("accion").notNull(),
  recursoTipo: text("recurso_tipo").notNull(),
  recursoId: uuid("recurso_id"),
  // Non-null required at the app layer (see lib/audit.ts) whenever `accion`
  // de-anonymizes consultation content for an admin actor — enforced before
  // the insert happens, not just recorded after the fact.
  motivo: text("motivo"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Generic rate-limit event log. One row per attempt within the tracked
 * window; `key` scopes it to a route + actor (e.g. `consulta:${userId}`).
 * Kept as its own table (not in-memory) since the app deploys to Vercel's
 * serverless runtime, where in-memory counters don't survive across
 * invocations.
 */
export const rateLimitEvents = pgTable("rate_limit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Chunked, embedded legal corpus (issue #3) — grounds the AI consultation's
 * citations (issue #4) so it can only cite articles that were actually
 * retrieved, never hallucinated. v1 scope: codes/statutes only, 3 branches
 * (civil_comercial, laboral, penal) — see epic #1 for why jurisprudencia is
 * out of scope.
 */
export const legalCorpusChunks = pgTable(
  "legal_corpus_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codigo: text("codigo").notNull(),
    articulo: text("articulo").notNull(),
    ramaDerecho: text("rama_derecho", { enum: RAMAS_DERECHO }).notNull(),
    texto: text("texto").notNull(),
    // Source URL for traceability — every citation should be able to point
    // back to exactly where it came from.
    fuenteUrl: text("fuente_url").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    ingestedAt: timestamp("ingested_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // ivfflat needs `lists` tuned to row count; fine as a default for v1's
    // corpus size (thousands of articles, not millions). Revisit if
    // retrieval quality/latency suffers once real data is loaded.
    index("legal_corpus_chunks_embedding_idx").using(
      "ivfflat",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type AuditLogEntry = typeof auditLog.$inferSelect;
export type LegalCorpusChunk = typeof legalCorpusChunks.$inferSelect;
export type NewLegalCorpusChunk = typeof legalCorpusChunks.$inferInsert;

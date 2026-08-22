import { pgTable, uuid, text, timestamp, jsonb, date, vector, boolean, unique } from "drizzle-orm/pg-core";

/** Matches OpenAI's text-embedding-3-small output dimension. */
export const EMBEDDING_DIMENSIONS = 1536;

export const RAMAS_DERECHO = ["civil_comercial", "laboral", "derecho_consumidor", "derecho_familia"] as const;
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
  // SET NULL, not CASCADE: audit records survive account deletion (issue #7's
  // hard-delete) as a compliance/security trail of what happened, they just
  // lose the link to a now-deleted actor's identity.
  actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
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

export const ESTADOS_VERIFICACION = ["pendiente", "verificado", "rechazado"] as const;
export type EstadoVerificacion = (typeof ESTADOS_VERIFICACION)[number];

/**
 * dni_cuit and matricula are stored as AES-256-GCM ciphertext (base64),
 * encrypted/decrypted in the application layer (lib/crypto/pii.ts) — not
 * plaintext, even though the database itself is encrypted at rest. See
 * issue #5.
 */
export const profesionales = pgTable("profesionales", {
  id: uuid("id").primaryKey().defaultRandom(),
  // CASCADE: deleting the account deletes their professional record too
  // (issue #7's hard-delete).
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  dniCuit: text("dni_cuit").notNull(),
  matricula: text("matricula").notNull(),
  colegio: text("colegio").notNull().default("Colegio de Abogados de Mendoza"),
  especialidad: text("especialidad").array().notNull(),
  estadoVerificacion: text("estado_verificacion", { enum: ESTADOS_VERIFICACION })
    .notNull()
    .default("pendiente"),
  // SET NULL: if the admin who verified this record later deletes their own
  // account, the professional record itself must survive — only the "who
  // verified it" attribution is lost.
  verificadoPor: uuid("verificado_por").references(() => profiles.id, { onDelete: "set null" }),
  verificadoEn: timestamp("verificado_en", { withTimezone: true }),
  // Tracked only in v1 — no automated reminder/enforcement (epic #1 scope).
  revalidaEn: date("revalida_en"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Chunked, embedded legal corpus (issue #3) — grounds the AI consultation's
 * citations (issue #4) so it can only cite articles that were actually
 * retrieved, never hallucinated. v1 scope: codes/statutes only, 4 branches
 * (civil_comercial, laboral, derecho_consumidor, derecho_familia) — see
 * epic #1 for why jurisprudencia is out of scope. Penal was in v1's initial
 * 3-branch set but was removed (criminal-law liability risk, and legal
 * representation is typically mandatory there) in favor of derecho_consumidor
 * and derecho_familia.
 */
export const legalCorpusChunks = pgTable("legal_corpus_chunks", {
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
});
// No approximate-nearest-neighbor index (ivfflat/hnsw) on `embedding` —
// deliberately. Tried ivfflat first; it silently returned far fewer rows
// than requested (5 instead of the requested 20) when combined with a
// rama_derecho filter, because ivfflat only scans a small number of index
// clusters by default (probes=1) and filters *after*, so genuinely
// matching rows outside the probed clusters are dropped rather than
// returned. Caught via a live retrieval test that requested top-20 and got
// 5. At this corpus's scale (~3,300 rows total, not millions), a plain
// sequential scan is both fast enough and — the part that actually
// matters here — exact, not approximate. Revisit only if the corpus grows
// by orders of magnitude.

export const CONSULTA_ESTADOS = [
  "procesando",
  "completada",
  "sin_fundamento",
  "fuera_de_alcance",
  "error",
] as const;
export type ConsultaEstado = (typeof CONSULTA_ESTADOS)[number];

// Branch classification for a consulta is broader than RAMAS_DERECHO (which
// stays 3-value, used by retrieval's branch filter): a case can also land on
// "fuera_de_alcance" when it's outside the 3 supported branches entirely.
export type ConsultaRama = RamaDerecho | "fuera_de_alcance";

/**
 * A single AI consultation (issue #4). `respuestaIa` holds the structured
 * response shape once `estado` reaches a terminal completed state:
 * `{ encuadre_legal, articulos_citados: [{codigo, articulo, texto}],
 * texto_respuesta, nota_alcance }`. Null for `fuera_de_alcance` and
 * `sin_fundamento` — those outcomes render fixed Spanish copy keyed off
 * `estado` alone, not a parsed JSON shape.
 *
 * No `audio_url` column: raw audio is never persisted — only the
 * user-confirmed (possibly edited) transcription text is stored.
 */
export const consultas = pgTable("consultas", {
  id: uuid("id").primaryKey().defaultRandom(),
  // CASCADE: deleting the account deletes their consultas too (issue #7's
  // hard-delete) — consentimientos.consultaId cascades further from there.
  clienteId: uuid("cliente_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  ramaDerecho: text("rama_derecho", { enum: [...RAMAS_DERECHO, "fuera_de_alcance"] }).notNull(),
  textoCaso: text("texto_caso").notNull(),
  respuestaIa: jsonb("respuesta_ia"),
  estado: text("estado", { enum: CONSULTA_ESTADOS }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Client-to-professional referral (issue #6). Creating a row is itself
 * implicit consent to share `resumenAnonimizado` (PII-scrubbed, generated
 * once at creation time via lib/consultas/pii-scrubber.ts) with the
 * professional — a separate, later action flips `consentimientoOtorgado`
 * to grant full contact-info reveal. Declining is simply never flipping
 * it; the professional then only ever sees the anonymized summary,
 * permanently, not a dead end with zero data.
 */
export const consentimientos = pgTable(
  "consentimientos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Both CASCADE (issue #7's hard-delete): a referral has no meaning once
    // either side of it is gone.
    consultaId: uuid("consulta_id")
      .notNull()
      .references(() => consultas.id, { onDelete: "cascade" }),
    profesionalId: uuid("profesional_id")
      .notNull()
      .references(() => profesionales.id, { onDelete: "cascade" }),
    resumenAnonimizado: text("resumen_anonimizado").notNull(),
    consentimientoOtorgado: boolean("consentimiento_otorgado").notNull().default(false),
    consentimientoEn: timestamp("consentimiento_en", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // A client can only refer a given consulta to a given professional once.
    unique("consentimientos_consulta_profesional_unique").on(table.consultaId, table.profesionalId),
  ],
);

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type AuditLogEntry = typeof auditLog.$inferSelect;
export type Profesional = typeof profesionales.$inferSelect;
export type NewProfesional = typeof profesionales.$inferInsert;
export type LegalCorpusChunk = typeof legalCorpusChunks.$inferSelect;
export type NewLegalCorpusChunk = typeof legalCorpusChunks.$inferInsert;
export type Consulta = typeof consultas.$inferSelect;
export type NewConsulta = typeof consultas.$inferInsert;
export type Consentimiento = typeof consentimientos.$inferSelect;
export type NewConsentimiento = typeof consentimientos.$inferInsert;

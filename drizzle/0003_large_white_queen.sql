CREATE TABLE "consultas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"rama_derecho" text NOT NULL,
	"texto_caso" text NOT NULL,
	"respuesta_ia" jsonb,
	"estado" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_cliente_id_profiles_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Defense-in-depth, consistent with profiles.role and legal_corpus_chunks.rama_derecho:
-- Drizzle's `{ enum }` is TS-only, not a DB constraint.
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_rama_derecho_check" CHECK ("rama_derecho" IN ('civil_comercial', 'laboral', 'penal', 'fuera_de_alcance'));
--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_estado_check" CHECK ("estado" IN ('procesando', 'completada', 'sin_fundamento', 'fuera_de_alcance', 'error'));
--> statement-breakpoint
-- RLS on, no client policies: consultas holds the user's case text, read/written
-- only by trusted server code (route handlers) via the privileged connection,
-- consistent with audit_log/rate_limit_events. The client never queries this
-- table directly via supabase-js.
ALTER TABLE "consultas" ENABLE ROW LEVEL SECURITY;
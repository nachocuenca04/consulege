CREATE TABLE "profesionales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"dni_cuit" text NOT NULL,
	"matricula" text NOT NULL,
	"colegio" text DEFAULT 'Colegio de Abogados de Mendoza' NOT NULL,
	"especialidad" text[] NOT NULL,
	"estado_verificacion" text DEFAULT 'pendiente' NOT NULL,
	"verificado_por" uuid,
	"verificado_en" timestamp with time zone,
	"revalida_en" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_verificado_por_profiles_id_fk" FOREIGN KEY ("verificado_por") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Defense-in-depth, same pattern as profiles.role: Drizzle's `{ enum }` and
-- array typing are TS-only, not DB constraints.
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_estado_verificacion_check" CHECK ("estado_verificacion" IN ('pendiente', 'verificado', 'rechazado'));
--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_especialidad_valid_check" CHECK ("especialidad" <@ ARRAY['civil_comercial','laboral','penal']::text[]);
--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_especialidad_nonempty_check" CHECK (array_length("especialidad", 1) > 0);
--> statement-breakpoint
-- Only one professional profile per user.
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_user_id_unique" UNIQUE ("user_id");
--> statement-breakpoint
-- Speeds up the admin queue query (WHERE estado_verificacion = 'pendiente').
CREATE INDEX "profesionales_estado_verificacion_idx" ON "profesionales" ("estado_verificacion");
--> statement-breakpoint
-- RLS: same posture as every other table — app-layer RBAC (lib/rbac.ts) is
-- the actual enforcement, this is a defense-in-depth backstop for any future
-- non-privileged connection path.
ALTER TABLE "profesionales" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "profesionales_select_own" ON "profesionales" FOR SELECT USING (auth.uid() = user_id);
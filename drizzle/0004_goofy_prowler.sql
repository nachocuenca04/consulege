CREATE TABLE "consentimientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consulta_id" uuid NOT NULL,
	"profesional_id" uuid NOT NULL,
	"resumen_anonimizado" text NOT NULL,
	"consentimiento_otorgado" boolean DEFAULT false NOT NULL,
	"consentimiento_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consentimientos_consulta_profesional_unique" UNIQUE("consulta_id","profesional_id")
);
--> statement-breakpoint
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_consulta_id_consultas_id_fk" FOREIGN KEY ("consulta_id") REFERENCES "public"."consultas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- RLS on, no client policies: holds the client's PII-scrubbed case summary
-- and (once consentimiento_otorgado) the pathway to their contact info —
-- read/written only by trusted server code via the privileged connection,
-- consistent with every other table here.
ALTER TABLE "consentimientos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_actor_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "consentimientos" DROP CONSTRAINT "consentimientos_consulta_id_consultas_id_fk";
--> statement-breakpoint
ALTER TABLE "consentimientos" DROP CONSTRAINT "consentimientos_profesional_id_profesionales_id_fk";
--> statement-breakpoint
ALTER TABLE "consultas" DROP CONSTRAINT "consultas_cliente_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "profesionales" DROP CONSTRAINT "profesionales_user_id_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "profesionales" DROP CONSTRAINT "profesionales_verificado_por_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_consulta_id_consultas_id_fk" FOREIGN KEY ("consulta_id") REFERENCES "public"."consultas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_profesional_id_profesionales_id_fk" FOREIGN KEY ("profesional_id") REFERENCES "public"."profesionales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultas" ADD CONSTRAINT "consultas_cliente_id_profiles_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profesionales" ADD CONSTRAINT "profesionales_verificado_por_profiles_id_fk" FOREIGN KEY ("verificado_por") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
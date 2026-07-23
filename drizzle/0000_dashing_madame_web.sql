CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"accion" text NOT NULL,
	"recurso_tipo" text NOT NULL,
	"recurso_id" uuid,
	"motivo" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"role" text DEFAULT 'cliente' NOT NULL,
	"consentimiento_transf_intl_en" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- profiles.id -> auth.users.id. `auth` is Supabase-managed; drizzle-kit
-- doesn't know about it, so this FK is hand-authored rather than generated.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_auth_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;
--> statement-breakpoint
-- Defense-in-depth: Drizzle's `{ enum: [...] }` only narrows the TypeScript
-- type, it does not create a Postgres constraint. Add one explicitly so a
-- direct SQL write (bypassing the app layer) can't set an invalid role.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_role_check" CHECK ("role" IN ('cliente', 'profesional', 'admin'));
--> statement-breakpoint
-- Auto-create a profiles row whenever a new Supabase Auth user signs up.
-- `nombre` comes from the signUp() call's options.data; role always starts
-- as 'cliente' — professional/admin are never self-assignable via signup.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nombre, role)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nombre', ''), 'cliente');
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
--> statement-breakpoint
-- Row-Level Security: defense-in-depth backstop behind the app-layer RBAC
-- guard (lib/rbac.ts). Admin operations use the service-role key from
-- trusted server code, which bypasses RLS entirely by design.
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rate_limit_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "profiles_select_own" ON "profiles" FOR SELECT USING (auth.uid() = id);
--> statement-breakpoint
-- WITH CHECK pins `role` to its current value on self-updates, so this
-- policy can never be used to self-escalate to 'admin'/'profesional' even if
-- something ends up querying through a non-privileged connection later.
CREATE POLICY "profiles_update_own" ON "profiles" FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid()));
--> statement-breakpoint
-- No client-facing policies on audit_log or rate_limit_events: both are
-- written/read only by trusted server code (service-role key), never
-- directly by an authenticated user's browser session.
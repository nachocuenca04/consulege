import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Privileged, non-cookie-based client — bypasses RLS via the service-role
// key. Deliberately NOT built on @supabase/ssr like server.ts/client.ts
// (those are session/cookie-aware; this one isn't tied to a request at
// all). First use of SUPABASE_SERVICE_ROLE_KEY in this app (issue #6) —
// keep its use confined to this module so the privileged-access surface
// stays small and auditable.
let client: SupabaseClient | null = null;

function getAdminClient(): SupabaseClient {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it to .env.local — needed to reveal a client's contact info to a professional after consent (issue #6).",
    );
  }
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  return client;
}

/**
 * Fetches a user's email from Supabase-managed auth.users — not queryable
 * via the normal `db` connection (drizzle.config.ts's schemaFilter
 * excludes `auth`). Only ever called after a client has granted
 * consentimiento_otorgado (see POST /api/profesionales/consentimientos).
 */
export async function getClientEmail(userId: string): Promise<string | null> {
  const admin = getAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return data.user.email ?? null;
}

/**
 * Deletes a user from Supabase-managed auth.users (issue #7, epic DoD #5 —
 * Ley 25.326 immediate hard-delete on request). `profiles.id` has
 * ON DELETE CASCADE on its FK to auth.users(id), and every downstream table
 * (consultas, profesionales, consentimientos) cascades from `profiles` in
 * turn — so this single call is the entire account deletion, not the first
 * step of a longer manual cleanup.
 */
export async function deleteAuthUser(userId: string): Promise<void> {
  const admin = getAdminClient();
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    throw new Error(`No se pudo eliminar la cuenta: ${error.message}`);
  }
}

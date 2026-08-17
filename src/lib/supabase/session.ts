import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Lightweight session check for public/optionally-authed pages (home,
 * login, register) that need to know whether to show the nav's authed
 * state — no role/profile lookup, no throw. Routes that actually require a
 * role keep using requireRole() in lib/rbac.ts; this is just for the nav.
 */
export async function isAuthed(): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Boolean(user);
}

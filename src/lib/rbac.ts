import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type Role = "cliente" | "profesional" | "admin";

export class UnauthorizedError extends Error {
  constructor(message = "No autenticado") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "No autorizado") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export type AuthedActor = { userId: string; role: Role };

/**
 * Server-side RBAC guard. Call at the top of every protected Route Handler.
 * Throws UnauthorizedError (no session) or ForbiddenError (wrong role) —
 * callers convert those to 401/403 via `guardResponse`.
 */
export async function requireRole(allowed: Role[]): Promise<AuthedActor> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new UnauthorizedError();
  }

  const [profile] = await db
    .select({ role: profiles.role })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  if (!profile) {
    throw new UnauthorizedError("Perfil no encontrado");
  }

  const role = profile.role as Role;
  if (!allowed.includes(role)) {
    throw new ForbiddenError(`Rol '${role}' no autorizado para esta acción`);
  }

  return { userId: user.id, role };
}

/** Converts a thrown RBAC error into the matching HTTP response; null if it isn't one. */
export function guardResponse(err: unknown): Response | null {
  if (err instanceof UnauthorizedError) {
    return Response.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return Response.json({ error: err.message }, { status: 403 });
  }
  return null;
}

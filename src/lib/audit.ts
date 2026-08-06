import { db } from "@/db";
import { auditLog } from "@/db/schema";
import type { Role } from "@/lib/rbac";

/**
 * Actions that expose identity-linked consultation content (name, contact
 * info) to an admin actor. Ley 25.326 "need to know": these require a
 * non-empty `motivo`, rejected before the DB is touched — not merely logged
 * after the fact. Extend this set in issues #4/#5 as those tables land.
 */
const DEANONYMIZING_ACTIONS = new Set<string>([
  "read_consulta_full",
  "read_profesional_pii",
]);

export class MotivoRequiredError extends Error {
  constructor() {
    super(
      "Se requiere un motivo para que un admin acceda a contenido de consulta desanonimizado",
    );
    this.name = "MotivoRequiredError";
  }
}

export type AuditEntry = {
  actorId: string;
  actorRole: Role;
  accion: string;
  recursoTipo: string;
  recursoId?: string;
  motivo?: string;
  metadata?: Record<string, unknown>;
};

/**
 * Records an audit_log row. Throws MotivoRequiredError — without writing
 * anything — if an admin actor performs a de-anonymizing action with no
 * `motivo`. Call this from every read/write to consultas or profesionales.
 */
export async function logAccess(entry: AuditEntry): Promise<void> {
  const requiresMotivo =
    entry.actorRole === "admin" && DEANONYMIZING_ACTIONS.has(entry.accion);

  if (requiresMotivo && !entry.motivo?.trim()) {
    throw new MotivoRequiredError();
  }

  await db.insert(auditLog).values({
    actorId: entry.actorId,
    accion: entry.accion,
    recursoTipo: entry.recursoTipo,
    recursoId: entry.recursoId,
    motivo: entry.motivo,
    metadata: entry.metadata,
  });
}
